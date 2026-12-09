import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { chamarIAJSON, ErroHttp, respostaErro, usuarioDaRequisicao } from "@/lib/servidor";
import { SCHEMA_TRIAGEM, SISTEMA_TRIAGEM } from "@/lib/prompts/triagem";
import { PERGUNTAS_TRIAGEM } from "@/lib/perguntas";
import { traduzirErro } from "@/lib/erros";
import { demoDeReserva, modoDemo, triagemDemo } from "@/lib/demo";
import { AVISO_LABORATORIO, type ResultadoTriagem } from "@/lib/tipos";

export const maxDuration = 120;

const Corpo = z.object({
  pasto_id: z.string().uuid(),
  fotos: z.array(z.string().min(1).max(300)).min(2).max(4),
  respostas: z.record(z.string(), z.string().max(200)),
});

const Resultado = z.object({
  fotos_adequadas: z.boolean(),
  problema_fotos: z.string().nullable(),
  resumo: z.string(),
  indicios: z.array(z.object({ titulo: z.string(), explicacao: z.string() })),
  confianca: z.enum(["baixa", "media", "alta"]),
  motivo_confianca: z.string(),
  recomenda_tecnico: z.boolean(),
  urgencia: z.enum(["baixa", "media", "alta"]),
  proximos_passos: z.array(z.string()),
  aviso: z.string(),
});

export async function POST(req: Request) {
  try {
    const { db, user } = await usuarioDaRequisicao(req);
    const corpo = Corpo.safeParse(await req.json());
    if (!corpo.success) throw new ErroHttp(400, "Envie de 2 a 4 fotos e as respostas.");
    const { pasto_id, fotos, respostas } = corpo.data;
    if (!fotos.every((f) => f.startsWith(`${user.id}/`))) throw new ErroHttp(403, "Foto inválida.");

    // RLS garante que o pasto é do produtor
    const { data: pasto } = await db.from("pastos").select("*, propriedades(nome, municipio)").eq("id", pasto_id).single();
    if (!pasto) throw new ErroHttp(404, "Pasto não encontrado.");

    const { data: triagem, error: e1 } = await db
      .from("triagens")
      .insert({ pasto_id, foto_urls: fotos, respostas })
      .select()
      .single();
    if (e1) throw new ErroHttp(400, traduzirErro(e1));

    const chamar = async () => {
      // baixa as fotos do bucket privado (como o usuário) e manda para a IA
      const imagens: Anthropic.Beta.BetaContentBlockParam[] = [];
      for (const caminho of fotos) {
        const { data, error } = await db.storage.from("fotos").download(caminho);
        if (error || !data) throw new ErroHttp(400, `Não consegui ler uma das fotos. ${error ? traduzirErro(error) : "Tente enviar de novo."}`);
        const b64 = Buffer.from(await data.arrayBuffer()).toString("base64");
        const tipo = (["image/jpeg", "image/png", "image/webp"].includes(data.type) ? data.type : "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
        imagens.push({ type: "image", source: { type: "base64", media_type: tipo, data: b64 } });
      }

      const textoRespostas = PERGUNTAS_TRIAGEM.filter((q) => respostas[q.id])
        .map((q) => `- ${q.texto} → ${respostas[q.id]}`)
        .join("\n");
      const prop = pasto.propriedades as { nome?: string; municipio?: string } | null;

      const bruto = await chamarIAJSON({
        system: SISTEMA_TRIAGEM,
        effort: "medium",
        schema: SCHEMA_TRIAGEM as unknown as Record<string, unknown>,
        messages: [
          {
            role: "user",
            content: [
              ...imagens,
              {
                type: "text",
                text:
                  `Pasto: ${pasto.nome}${pasto.tipo_capim ? ` (capim: ${pasto.tipo_capim})` : ""}${pasto.area_ha ? `, ${pasto.area_ha} ha` : ""}.\n` +
                  `Município: ${prop?.municipio ?? "não informado"}. Mês atual: ${new Date().toLocaleDateString("pt-BR", { month: "long" })}.\n\n` +
                  `Respostas do produtor:\n${textoRespostas || "(sem respostas)"}\n\nFaça a triagem.`,
              },
            ],
          },
        ],
      });
      return bruto;
    };
    let bruto: unknown;
    if (modoDemo()) bruto = triagemDemo(respostas);
    else if (demoDeReserva()) {
      try {
        bruto = await chamar();
      } catch (e) {
        console.error("IA falhou; usando triagem de demonstração", e);
        bruto = triagemDemo(respostas);
      }
    } else bruto = await chamar();

    const validado = Resultado.safeParse(bruto);
    if (!validado.success) throw new ErroHttp(502, "A IA respondeu de forma incompleta. Tente de novo.");
    const resultado: ResultadoTriagem = {
      ...validado.data,
      aviso: AVISO_LABORATORIO, // frase obrigatória, sempre a mesma
      // regra do documento: confiança baixa → sempre recomenda técnico
      recomenda_tecnico: validado.data.recomenda_tecnico || validado.data.confianca === "baixa",
    };

    const { data: final, error: e2 } = await db.from("triagens").update({ resultado }).eq("id", triagem.id).select().single();
    if (e2) throw new ErroHttp(400, traduzirErro(e2));
    return Response.json({ triagem: final });
  } catch (e) {
    return respostaErro(e);
  }
}
