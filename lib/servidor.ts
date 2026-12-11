import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import Anthropic from "@anthropic-ai/sdk";
import type { Usuario } from "./tipos";
import { traduzirErro } from "./erros";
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
  if (!token) throw new ErroHttp(401, "O app não enviou o login.");
  const db = createClient(URL_SB, ANON, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) {
    console.error("Token recusado pelo Supabase:", error?.status, error?.message);
    throw new ErroHttp(401, "Sua sessão expirou.");
  }
  const { data: perfil } = await db.from("usuarios").select("*").eq("id", data.user.id).single();
  if (!perfil) throw new ErroHttp(403, "Perfil não encontrado.");
  return { db, user: data.user, perfil: perfil as Usuario };
}

/** Cliente com a service role — só no servidor (apagar conta e bot de WhatsApp, sempre filtrando pelo usuário). */
export function dbAdmin(): SupabaseClient {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chave) throw new ErroHttp(500, "Esta função precisa da chave SUPABASE_SERVICE_ROLE_KEY cadastrada na Vercel (Supabase → Project Settings → API Keys → secret/service_role).");
  return createClient(URL_SB, chave, { auth: { persistSession: false, autoRefreshToken: false } });
}

let anthropic: Anthropic | null = null;
export function claude(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY)
    throw new ErroHttp(500, "A IA não está configurada no servidor. Cadastre GEMINI_API_KEY (grátis em aistudio.google.com) na Vercel e faça Redeploy.");
  if (!anthropic) anthropic = new Anthropic();
  return anthropic;
}

export const MODELO = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function respostaErro(e: unknown) {
  if (e instanceof ErroHttp) return Response.json({ erro: e.message }, { status: e.status });
  if (e instanceof ErroGemini) {
    console.error("Erro da API Gemini", e.status, e.message);
    const t = e.message;
    let erro: string;
    let status = 502;
    if (e.status === 0 && /tempo/.test(t)) erro = "A IA demorou demais para responder. Tente de novo; na triagem, use 2 ou 3 fotos.";
    else if (e.status === 0) erro = "O servidor não conseguiu falar com o Gemini agora. Tente de novo em instantes.";
    else if (/API_KEY_INVALID|API key not valid|API key expired/i.test(t)) erro = "A chave do Gemini não é válida. Crie outra em aistudio.google.com, troque GEMINI_API_KEY na Vercel e faça Redeploy.";
    else if (/SERVICE_DISABLED|has not been used|is disabled/i.test(t)) erro = "A API do Gemini não está ativada para esta chave. Crie a chave pelo Google AI Studio (aistudio.google.com) e troque na Vercel.";
    else if (/location is not supported|FAILED_PRECONDITION/i.test(t)) erro = "O Gemini não está disponível na região do servidor. Na Vercel, mude a região das funções para São Paulo (gru1) ou EUA.";
    else if (e.status === 401 || e.status === 403) erro = "A chave do Gemini não tem permissão. Confira GEMINI_API_KEY na Vercel e faça Redeploy.";
    else if (e.status === 404) erro = `O modelo "${MODELO_GEMINI}" não existe ou não está liberado. Apague GEMINI_MODEL na Vercel para usar o padrão.`;
    else if (e.status === 429 && /PerDay|per day|daily/i.test(t)) { erro = "O limite diário gratuito do Gemini acabou. Volta a funcionar amanhã, ou ative o modo de demonstração (MODO_DEMO=1)."; status = 429; }
    else if (e.status === 429) { erro = "Muitos pedidos ao Gemini em pouco tempo (limite do plano gratuito). Espere 1 minuto e tente de novo."; status = 429; }
    else if (e.status === 422) erro = "O Gemini bloqueou esta análise pelos filtros de segurança dele. Reformule a pergunta ou tente outras fotos.";
    else if (e.status === 413) erro = "A resposta da IA ficou longa demais e foi cortada. Tente de novo.";
    else if (e.status === 502) erro = "A IA respondeu num formato que o app não entendeu. Tente de novo.";
    else if (e.status === 400 && /image|inline|mime/i.test(t)) erro = "O Gemini não conseguiu ler uma das fotos. Tire as fotos de novo e envie.";
    else if (e.status === 400) erro = "O Gemini recusou o pedido. Tente de novo; se repetir, veja os logs da Vercel.";
    else if (e.status >= 500) erro = "O Gemini está instável ou sobrecarregado agora. Tente de novo em 1 minuto.";
    else erro = "A IA não respondeu agora. Tente de novo em instantes.";
    return Response.json({ erro: `${erro} [Gemini ${e.status || "sem resposta"}]` }, { status });
  }
  if (e instanceof Anthropic.RateLimitError) return Response.json({ erro: "Muitas consultas agora. Tente em 1 minuto." }, { status: 429 });
  if (e instanceof Anthropic.APIError) {
    console.error("Erro da API Claude", e.status, e.message);
    const texto = String(e.message ?? "").toLowerCase();
    let erro = "O serviço de análise está indisponível. Tente de novo em instantes.";
    if (e.status === 401) erro = "Chave da Claude API inválida no servidor (ANTHROPIC_API_KEY). Confira a variável na Vercel e publique de novo.";
    else if (e.status === 403) erro = "A chave da Claude API não tem permissão para este modelo. Confira a conta em console.anthropic.com.";
    else if (e.status === 404) erro = `Modelo "${MODELO}" não encontrado para esta chave. Ajuste CLAUDE_MODEL na Vercel.`;
    else if (e.status === 400 && /credit|billing|balance/.test(texto)) erro = "A conta da Claude API está sem créditos. Adicione créditos em console.anthropic.com ou cadastre GEMINI_API_KEY (grátis) na Vercel.";
    else if (e.status === 400) erro = "A análise recusou o pedido (erro 400). Veja os logs da Vercel para o detalhe.";
    else if (e.status === 529 || e.status === 503) erro = "O serviço de análise está sobrecarregado agora. Tente de novo em 1 minuto.";
    else if (e.status === undefined) erro = "O servidor não conseguiu falar com a Claude API (conexão ou tempo esgotado). Tente de novo.";
    return Response.json({ erro: `${erro}${e.status ? ` [${e.status}]` : ""}` }, { status: 502 });
  }
  console.error(e);
  return Response.json({ erro: traduzirErro(e, "Erro inesperado no servidor. Tente de novo.") }, { status: 500 });
}

/**
 * Chamada ao Claude com saída JSON estruturada e fallback automático do servidor
 * (se o modelo recusar por engano, a própria API tenta outro modelo).
 */
export async function chamarIAJSON(opts: {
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
