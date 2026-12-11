import "server-only";
/**
 * Google Gemini como alternativa gratuita para testes (chave grátis do Google AI Studio).
 * Ativa quando GEMINI_API_KEY está preenchida. Modelo padrão: gemini-2.5-flash (tem plano gratuito).
 * Chamada REST direta, sem biblioteca extra.
 */
import type Anthropic from "@anthropic-ai/sdk";

export const MODELO_GEMINI = process.env.GEMINI_MODEL || "gemini-2.5-flash";
export const usaGemini = () => Boolean(process.env.GEMINI_API_KEY) && process.env.IA_PROVEDOR !== "claude";

/** status 0 = não houve resposta (sem conexão ou tempo esgotado) */
export class ErroGemini extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

type Parte = { text: string } | { inlineData: { mimeType: string; data: string } };

/** Converte as mensagens no formato da Claude para o formato do Gemini (texto e imagens base64). */
function converter(messages: Anthropic.Beta.BetaMessageParam[]) {
  return messages.map((m) => {
    const partes: Parte[] = [];
    if (typeof m.content === "string") partes.push({ text: m.content });
    else
      for (const b of m.content ?? []) {
        if (b.type === "text") partes.push({ text: b.text });
        else if (b.type === "image" && b.source.type === "base64")
          partes.push({ inlineData: { mimeType: b.source.media_type, data: b.source.data } });
      }
    return { role: m.role === "assistant" ? "model" : "user", parts: partes };
  });
}

async function postar(corpo: unknown) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELO_GEMINI)}:generateContent`;
  try {
    return await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": (process.env.GEMINI_API_KEY ?? "").trim() },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(55_000),
    });
  } catch (e) {
    const tempo = e instanceof Error && /timeout|abort/i.test(e.name + e.message);
    throw new ErroGemini(0, tempo ? "tempo esgotado" : `sem conexão: ${e instanceof Error ? e.message : e}`);
  }
}

export async function chamarGeminiJSON(opts: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  schema: Record<string, unknown>;
}): Promise<unknown> {
  const base = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: converter(opts.messages),
  };
  // formato novo da API (responseFormat); se esta versão não aceitar, tenta o formato anterior
  let resp = await postar({ ...base, generationConfig: { responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: opts.schema } } } });
  if (resp.status === 400) {
    const txt = await resp.text();
    if (/responseFormat|unknown name|invalid json payload/i.test(txt))
      resp = await postar({ ...base, generationConfig: { responseMimeType: "application/json", responseJsonSchema: opts.schema } });
    else throw new ErroGemini(400, txt.slice(0, 500));
  }
  if (!resp.ok) throw new ErroGemini(resp.status, (await resp.text()).slice(0, 500));
  const dados = (await resp.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (dados.promptFeedback?.blockReason) throw new ErroGemini(422, `Bloqueado: ${dados.promptFeedback.blockReason}`);
  const fim = dados.candidates?.[0]?.finishReason ?? "";
  if (/SAFETY|BLOCKLIST|PROHIBITED|SPII|RECITATION/.test(fim)) throw new ErroGemini(422, `Bloqueado: ${fim}`);
  if (fim === "MAX_TOKENS") throw new ErroGemini(413, "resposta longa demais");
  const texto = (dados.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  try {
    return JSON.parse(texto.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    throw new ErroGemini(502, `formato inválido (${fim || "?"})`);
  }
}

/**
 * Transcreve um áudio curto (nota de voz do WhatsApp, ogg/opus) para texto em português.
 * A Claude API não recebe áudio; por isso a transcrição é sempre do Gemini, mesmo com IA_PROVEDOR=claude.
 */
export async function transcreverAudio(audio: { mime: string; base64: string }): Promise<string> {
  if (!process.env.GEMINI_API_KEY) throw new ErroGemini(401, "GEMINI_API_KEY não configurada");
  const resp = await postar({
    systemInstruction: {
      parts: [{ text: "Você transcreve notas de voz de produtores rurais do Brasil. Devolva só o que a pessoa falou, em português, sem comentários. Escreva números com algarismos (ex.: 172 litros, 600 reais). Se não houver fala, devolva vazio." }],
    },
    contents: [{ role: "user", parts: [{ inlineData: { mimeType: audio.mime, data: audio.base64 } }, { text: "Transcreva este áudio." }] }],
    generationConfig: { temperature: 0 },
  });
  if (!resp.ok) throw new ErroGemini(resp.status, (await resp.text()).slice(0, 500));
  const dados = (await resp.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return (dados.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim().replace(/^["“]|["”]$/g, "");
}
