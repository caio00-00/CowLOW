import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";
import type { Usuario } from "./tipos";
import { chamarGeminiJSON, ErroGemini, MODELO_GEMINI, usaGemini } from "./gemini";

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;

export class ErroHttp extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

/** Cliente Supabase agindo COMO o usuário (as regras de RLS valem). */
export async function usuarioDaRequisicao(req: Request): Promise<{ db: SupabaseClient; user: User; perfil: Usuario }> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new ErroHttp(401, "Entre na sua conta.");
  const db = createClient(URL_SB, ANON, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new ErroHttp(401, "Sessão expirada. Entre de novo.");
  const { data: perfil } = await db.from("usuarios").select("*").eq("id", data.user.id).single();
  if (!perfil) throw new ErroHttp(403, "Perfil não encontrado.");
  return { db, user: data.user, perfil: perfil as Usuario };
}

/** Cliente com a service role — só no servidor, só para apagar conta. */
export function dbAdmin(): SupabaseClient {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) throw new ErroHttp(500, "SUPABASE_SERVICE_ROLE_KEY não configurada.");
  return createClient(URL_SB, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}

let anthropic: Anthropic | null = null;
export function claude(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) throw new ErroHttp(500, "ANTHROPIC_API_KEY não configurada no servidor.");
  if (!anthropic) anthropic = new Anthropic();
  return anthropic;
}

export const MODELO = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function respostaErro(e: unknown) {
  if (e instanceof ErroHttp) return Response.json({ erro: e.message }, { status: e.status });
  if (e instanceof ErroGemini) {
    console.error("Erro da API Gemini", e.status, e.message);
    let erro = "O serviço de análise (Gemini) está indisponível. Tente de novo em instantes.";
    if (e.status === 400 && /api key|api_key/i.test(e.message)) erro = "Chave do Gemini inválida (GEMINI_API_KEY). Confira a variável na Vercel e faça Redeploy.";
    else if (e.status === 401 || e.status === 403) erro = "Chave do Gemini inválida ou sem permissão (GEMINI_API_KEY). Confira a variável na Vercel.";
    else if (e.status === 404) erro = `Modelo "${MODELO_GEMINI}" não encontrado no Gemini. Ajuste GEMINI_MODEL na Vercel.`;
    else if (e.status === 429) erro = "Limite do plano gratuito do Gemini atingido. Espere 1 minuto e tente de novo.";
    else if (e.status === 400) erro = "O Gemini recusou o pedido (erro 400). Veja os logs da Vercel para o detalhe.";
    return Response.json({ erro: `${erro} [${e.status}]` }, { status: 502 });
  }
  if (e instanceof Anthropic.RateLimitError) return Response.json({ erro: "Muitas consultas agora. Tente em 1 minuto." }, { status: 429 });
  if (e instanceof Anthropic.APIError) {
    console.error("Erro da API Claude", e.status, e.message);
    const texto = String(e.message ?? "").toLowerCase();
    let erro = "O serviço de análise está indisponível. Tente de novo em instantes.";
    if (e.status === 401) erro = "Chave da Claude API inválida no servidor (ANTHROPIC_API_KEY). Confira a variável na Vercel e publique de novo.";
    else if (e.status === 403) erro = "A chave da Claude API não tem permissão para este modelo. Confira a conta em console.anthropic.com.";
    else if (e.status === 404) erro = `Modelo "${MODELO}" não encontrado para esta chave. Ajuste CLAUDE_MODEL na Vercel.`;
    else if (e.status === 400 && /credit|billing|balance/.test(texto)) erro = "A conta da Claude API está sem créditos. Adicione créditos em console.anthropic.com (Billing).";
    else if (e.status === 400) erro = "A análise recusou o pedido (erro 400). Veja os logs da Vercel para o detalhe.";
    else if (e.status === 529 || e.status === 503) erro = "O serviço de análise está sobrecarregado agora. Tente de novo em 1 minuto.";
    else if (e.status === undefined) erro = "O servidor não conseguiu falar com a Claude API (conexão ou tempo esgotado). Tente de novo.";
    return Response.json({ erro: `${erro}${e.status ? ` [${e.status}]` : ""}` }, { status: 502 });
  }
  console.error(e);
  return Response.json({ erro: "Erro inesperado no servidor." }, { status: 500 });
}

/**
 * Chamada ao Claude com saída JSON estruturada e fallback automático do servidor
 * (se o modelo recusar por engano, a própria API tenta outro modelo).
 */
export async function chamarClaudeJSON(opts: {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
}): Promise<unknown> {
  if (usaGemini()) return chamarGeminiJSON(opts);
  const resp = await claude().beta.messages.create({
    model: MODELO,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: opts.system,
    output_config: { effort: opts.effort ?? "medium", format: { type: "json_schema", schema: opts.schema } },
    messages: opts.messages,
  });
  if (resp.stop_reason === "refusal") throw new ErroHttp(422, "Não foi possível analisar este pedido.");
  if (resp.stop_reason === "max_tokens") throw new ErroHttp(502, "A resposta ficou longa demais. Tente de novo.");
  const texto = resp.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErroHttp(502, "Resposta da análise veio em formato inválido. Tente de novo.");
  }
}
