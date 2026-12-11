import { z } from "zod";
import { ErroHttp, respostaErro, usuarioDaRequisicao } from "@/lib/servidor";
import { analisarFotos, type Imagem } from "@/lib/analise-ia";
import { traduzirErro } from "@/lib/erros";
import { analiseFotoAtiva } from "@/lib/recursos";
import { TIPOS_FOTO, type AnaliseFoto, type TipoFoto } from "@/lib/tipos";

export const maxDuration = 120;

const Corpo = z.object({
  fotos: z.array(z.string().min(1).max(300)).min(1).max(3),
  tipo: z.enum(["auto", ...TIPOS_FOTO] as ["auto", ...TipoFoto[]]),
  descricao: z.string().max(500).nullish(),
});

/** Análise por foto de qualquer situação (vaca, úbere, ferida, carrapato, cocho, silagem, fezes, pasto). */
export async function POST(req: Request) {
  try {
    // desligada por enquanto (lib/recursos.ts)
    if (!analiseFotoAtiva()) throw new ErroHttp(404, "A análise por foto está desligada por enquanto.");
    const { db, user } = await usuarioDaRequisicao(req);
    const corpo = Corpo.safeParse(await req.json());
    if (!corpo.success) throw new ErroHttp(400, "Envie de 1 a 3 fotos.");
    const { fotos, tipo } = corpo.data;
    const descricao = corpo.data.descricao?.trim() || null;
    if (!fotos.every((f) => f.startsWith(`${user.id}/`))) throw new ErroHttp(403, "Foto inválida.");

    const { data: prop } = await db.from("propriedades").select("id,nome,municipio").eq("produtor_id", user.id).order("criado_em").limit(1).maybeSingle();
    if (!prop) throw new ErroHttp(400, "Cadastre sua propriedade primeiro.");
    const { data: lotes } = await db.from("lotes").select("nome,qtd_animais,categoria").eq("propriedade_id", prop.id);

    const imagens: Imagem[] = [];
    for (const caminho of fotos) {
      const { data, error } = await db.storage.from("fotos").download(caminho);
      if (error || !data) throw new ErroHttp(400, `Não consegui ler uma das fotos. ${error ? traduzirErro(error) : "Tente enviar de novo."}`);
      imagens.push({ mime: data.type, base64: Buffer.from(await data.arrayBuffer()).toString("base64") });
    }

    const rebanho = (lotes ?? []).map((l) => `${l.nome}: ${l.qtd_animais}${l.categoria ? ` (${l.categoria})` : ""}`).join("; ");
    const resultado = await analisarFotos({
      imagens,
      tipo,
      descricao,
      contexto: `Município: ${prop.municipio ?? "não informado"}.${rebanho ? ` Rebanho: ${rebanho}.` : ""}`,
    });

    const linha = { propriedade_id: prop.id, tipo: resultado.tipo ?? "outro", foto_urls: fotos, descricao, resultado, origem: "app" as const };
    const { data: salva, error } = await db.from("analises_foto").insert(linha).select().single();
    if (error) {
      // tabela ainda não criada (supabase/analise-foto.sql): mostra o resultado mesmo assim
      console.error("Análise por foto não foi salva:", error.code, error.message);
      return Response.json({ analise: { ...linha, id: null, data: new Date().toISOString() }, salvo: false });
    }
    return Response.json({ analise: salva as AnaliseFoto, salvo: true });
  } catch (e) {
    return respostaErro(e);
  }
}
