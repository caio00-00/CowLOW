/**
 * Telegram Bot API: segredo do webhook, leitura das mensagens, envio e download de áudio.
 * Docs: core.telegram.org/bots/api
 * As chaves ficam SÓ nas variáveis de ambiente do servidor (Vercel), nunca no código.
 *   TELEGRAM_BOT_TOKEN        token que o @BotFather entrega (123456:ABC...)
 *   TELEGRAM_WEBHOOK_SECRET   palavra inventada (letras, números, _ e -), enviada no setWebhook
 *                             como secret_token; o Telegram devolve no cabeçalho de cada aviso
 */
import { timingSafeEqual } from "node:crypto";
import type { MensagemRecebida, Remetente } from "../whatsapp/meta";

export const configurado = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_WEBHOOK_SECRET);

/** Confere o cabeçalho X-Telegram-Bot-Api-Secret-Token. */
export function segredoValido(cabecalho: string | null, segredo: string | undefined): boolean {
  if (!segredo || !cabecalho) return false;
  const a = Buffer.from(cabecalho, "utf8");
  const b = Buffer.from(segredo, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Comandos do Telegram ("/start 123456", "/custo@CowLowBot") viram o texto que o bot já entende. */
export function traduzirComando(texto: string): string {
  const m = texto.trim().match(/^\/([a-zA-Z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (!m) return texto.trim();
  const cmd = m[1].toLowerCase();
  const resto = (m[2] ?? "").trim();
  // o link t.me/<bot>?start=123456 chega como "/start 123456"
  if (cmd === "start") return /^\d{6}$/.test(resto) ? resto : "menu";
  if (cmd === "ajuda" || cmd === "help") return "menu";
  return resto ? `${cmd} ${resto}` : cmd;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const txt = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export interface MensagemTelegram extends MensagemRecebida {
  /** id do toque no botão, para responder ao Telegram (some o reloginho do botão) */
  callbackId?: string;
  /** mensagem que tinha os botões, para tirar os botões depois do toque */
  mensagemBotoes?: number;
}

/** O chat do Telegram vira o "remetente" do bot: sem telefone, o id do chat é a chave. */
const remetente = (chatId: number): Remetente => ({ numero: null, userId: String(chatId) });

/** Tira do aviso do Telegram só o que interessa (conversa privada: texto, voz, foto ou toque em botão). */
export function lerMensagem(payload: unknown): MensagemTelegram | null {
  const u = obj(payload);
  if (typeof u.update_id !== "number") return null;
  const id = String(u.update_id);

  if (u.callback_query) {
    const q = obj(u.callback_query);
    const msg = obj(q.message);
    const chat = obj(msg.chat);
    const qid = txt(q.id);
    if (!qid || chat.type !== "private" || typeof chat.id !== "number") return null;
    const dado = txt(q.data);
    return {
      id, remetente: remetente(chat.id), nome: txt(obj(q.from).first_name),
      tipo: "botao", botaoId: dado, texto: dado, audioId: null,
      callbackId: qid, mensagemBotoes: typeof msg.message_id === "number" ? msg.message_id : undefined,
    };
  }

  const m = obj(u.message);
  const chat = obj(m.chat);
  if (chat.type !== "private" || typeof chat.id !== "number") return null;
  const base = { id, remetente: remetente(chat.id), nome: txt(obj(m.from).first_name), texto: null, audioId: null, botaoId: null };
  const texto = txt(m.text);
  if (texto) return { ...base, tipo: "texto", texto: traduzirComando(texto) };
  const audio = txt(obj(m.voice).file_id) ?? txt(obj(m.audio).file_id);
  if (audio) return { ...base, tipo: "audio", audioId: audio };
  // foto: o Telegram manda vários tamanhos; o último é o maior
  const fotos = Array.isArray(m.photo) ? m.photo.map(obj) : [];
  const legenda = txt(m.caption);
  if (fotos.length) return { ...base, tipo: "imagem", midiaId: txt(fotos[fotos.length - 1].file_id), legenda };
  // foto mandada "como arquivo" (sem compressão)
  const doc = obj(m.document);
  if (/^image\//.test(txt(doc.mime_type) ?? "")) return { ...base, tipo: "imagem", midiaId: txt(doc.file_id), legenda };
  return { ...base, tipo: "outro" };
}

/** O texto do bot usa *negrito* (estilo WhatsApp); no Telegram vira HTML. */
export function paraHtml(texto: string): string {
  const esc = texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.replace(/\*([^*\n]+)\*/g, "<b>$1</b>");
}

const api = (metodo: string) => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${metodo}`;
const chatDe = (r: Remetente) => r.userId ?? r.numero ?? "";

class ErroTelegram extends Error {
  constructor(public status: number, public corpo: string) {
    super(`Telegram recusou (${status}): ${corpo.slice(0, 300)}`);
  }
}

async function chamar(metodo: string, corpo: Obj): Promise<Obj> {
  if (!process.env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN não configurado.");
  const r = await fetch(api(metodo), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(15_000),
  });
  const t = await r.text();
  if (!r.ok) throw new ErroTelegram(r.status, t);
  return obj(obj(JSON.parse(t)).result);
}

/** Envia texto (até 4096 caracteres). Se o HTML for recusado, manda sem formatação. */
async function enviar(para: Remetente, texto: string, extra: Obj = {}) {
  const t = texto.slice(0, 4000);
  try {
    await chamar("sendMessage", { chat_id: chatDe(para), text: paraHtml(t), parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...extra });
  } catch (e) {
    if (!(e instanceof ErroTelegram && e.status === 400 && /parse|entit/i.test(e.corpo))) throw e;
    await chamar("sendMessage", { chat_id: chatDe(para), text: t.replace(/\*/g, ""), ...extra });
  }
  console.log("[telegram] resposta enviada");
}

export function enviarTexto(para: Remetente, texto: string) {
  return enviar(para, texto);
}

/** Texto com botões embaixo (inline keyboard): o produtor toca em vez de digitar. */
export function enviarBotoes(para: Remetente, texto: string, botoes: { id: string; titulo: string }[]) {
  return enviar(para, texto, { reply_markup: { inline_keyboard: [botoes.slice(0, 3).map((b) => ({ text: b.titulo, callback_data: b.id }))] } });
}

/** Responde ao toque no botão e tira os botões da mensagem (evita tocar duas vezes). */
export async function fecharBotoes(para: Remetente, callbackId: string, mensagemId?: number) {
  await Promise.allSettled([
    chamar("answerCallbackQuery", { callback_query_id: callbackId }),
    mensagemId ? chamar("editMessageReplyMarkup", { chat_id: chatDe(para), message_id: mensagemId, reply_markup: { inline_keyboard: [] } }) : null,
  ]);
}

export function digitando(para: Remetente) {
  return chamar("sendChatAction", { chat_id: chatDe(para), action: "typing" });
}

/** Baixa uma nota de voz ou foto: o file_id vira um caminho (getFile) e o arquivo é baixado com o token. */
export async function baixarMidia(fileId: string): Promise<{ mime: string; base64: string }> {
  const f = await chamar("getFile", { file_id: fileId });
  const caminho = txt(f.file_path);
  if (!caminho) throw new Error("Telegram não devolveu o caminho do arquivo.");
  const arq = await fetch(`https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${caminho}`, { signal: AbortSignal.timeout(20_000) });
  if (!arq.ok) throw new Error(`Falha ao baixar o arquivo (${arq.status}).`);
  const bytes = Buffer.from(await arq.arrayBuffer());
  if (bytes.length > 15 * 1024 * 1024) throw new Error("Arquivo grande demais.");
  // notas de voz do Telegram são OGG/Opus; o servidor de arquivos costuma mandar application/octet-stream
  const ext = caminho.split(".").pop()?.toLowerCase();
  const mime =
    ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "png" ? "image/png" : ext === "webp" ? "image/webp"
    : ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4" : ext === "wav" ? "audio/wav" : "audio/ogg";
  return { mime, base64: bytes.toString("base64") };
}
