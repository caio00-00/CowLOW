import "server-only";
/**
 * Chamada à IA (Gemini) para analisar fotos de qualquer situação da fazenda.
 * Usada pela rota /api/foto (app) e pelo bot (WhatsApp e Telegram).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { chamarIAJSON, ErroHttp } from "./servidor";
import { SCHEMA_ANALISE, SISTEMA_FOTO } from "./prompts/triagem";
import { normalizar, RespostaIA } from "./analise";
import { analiseFotoDemo, demoDeReserva, modoDemo } from "./demo";
import { NOME_TIPO_FOTO, type ResultadoTriagem, type TipoFoto } from "./tipos";

export interface Imagem {
  mime: string;
  base64: string;
}

const MIMES = ["image/jpeg", "image/png", "image/webp"];

/** Bloco de imagem no formato que chamarIAJSON entende (convertido para o Gemini em lib/gemini.ts). */
export function blocoImagem(i: Imagem): Anthropic.Beta.BetaContentBlockParam {
  const mime = (MIMES.includes(i.mime) ? i.mime : "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
  return { type: "image", source: { type: "base64", media_type: mime, data: i.base64 } };
}

export const iaDisponivel = () => modoDemo() || demoDeReserva() || Boolean(process.env.GEMINI_API_KEY || process.env.ANTHROPIC_API_KEY);

export async function analisarFotos(opts: {
  imagens: Imagem[];
  /** "auto" = a IA descobre o que a foto mostra */
  tipo: TipoFoto | "auto";
  descricao?: string | null;
  /** propriedade, município, rebanho... */
  contexto?: string;
}): Promise<ResultadoTriagem> {
  const { imagens, tipo, descricao } = opts;
  const chamar = async () =>
    chamarIAJSON({
      system: SISTEMA_FOTO,
      effort: "medium",
      schema: SCHEMA_ANALISE as unknown as Record<string, unknown>,
      messages: [
        {
          role: "user",
          content: [
            ...imagens.map(blocoImagem),
            {
              type: "text",
              text:
                `Tipo escolhido pelo produtor: ${tipo === "auto" ? "não escolheu (descubra pela foto)" : NOME_TIPO_FOTO[tipo]}.\n` +
                `O que o produtor disse: ${descricao?.trim() ? `"${descricao.trim().slice(0, 500)}"` : "(nada)"}\n` +
                `${opts.contexto ?? ""}\nMês atual: ${new Date().toLocaleDateString("pt-BR", { month: "long" })}.\n\nAnalise a foto.`,
            },
          ],
        },
      ],
    });

  let bruto: unknown;
  if (modoDemo()) bruto = analiseFotoDemo(tipo, descricao);
  else if (demoDeReserva()) {
    try {
      bruto = await chamar();
    } catch (e) {
      console.error("IA falhou; usando análise de demonstração", e);
      bruto = analiseFotoDemo(tipo, descricao);
    }
  } else bruto = await chamar();

  const v = RespostaIA.safeParse(bruto);
  if (!v.success) {
    console.error("Análise por foto: resposta fora do formato", v.error.issues.slice(0, 3));
    throw new ErroHttp(502, "A IA respondeu de forma incompleta. Tente de novo.");
  }
  // o produtor escolheu o tipo: vale o dele, salvo quando a IA viu claramente outra coisa
  return normalizar(v.data, { tipo: tipo === "auto" ? undefined : v.data.tipo ?? tipo });
}
