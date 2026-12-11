/**
 * WhatsApp Cloud API (Meta): assinatura do webhook, leitura das mensagens, envio e download de áudio.
 * Docs: developers.facebook.com/docs/whatsapp/cloud-api
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const versao = () => process.env.WHATSAPP_GRAPH_VERSION || "v25.0";
const graph = (caminho: string) => `https://graph.facebook.com/${versao()}/${caminho}`;

/** Confere o cabeçalho X-Hub-Signature-256 ("sha256=<hex>") com o App Secret. */
export function assinaturaValida(corpoBruto: string, cabecalho: string | null, segredo: string): boolean {
  if (!cabecalho?.startsWith("sha256=") || !segredo) return false;
  const esperado = createHmac("sha256", segredo).update(corpoBruto, "utf8").digest();
  const recebido = Buffer.from(cabecalho.slice(7), "hex");
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

/** Quem mandou: número de telefone (quando a Meta envia) e o id do usuário na empresa (BSUID). */
export interface Remetente {
  numero: string | null;
  userId: string | null;
}

export interface MensagemRecebida {
  id: string;
  remetente: Remetente;
  nome: string | null;
  tipo: "texto" | "audio" | "botao" | "imagem" | "outro";
  texto: string | null;
  audioId: string | null;
  botaoId: string | null;
  /** foto: id da mídia no canal (para baixar) */
  midiaId?: string | null;
  /** texto escrito junto da foto */
  legenda?: string | null;
}

/** Chave estável do remetente: o BSUID quando existe, senão o número. */
export const chaveRemetente = (r: Remetente) => r.userId ?? r.numero ?? "";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const txt = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** Extrai as mensagens do payload do webhook (ignora status de entrega e outros eventos). */
export function lerMensagens(payload: unknown): MensagemRecebida[] {
  const saida: MensagemRecebida[] = [];
  for (const entry of lista(obj(payload).entry))
    for (const change of lista(obj(entry).changes)) {
      const value = obj(obj(change).value);
      const contatos = lista(value.contacts).map(obj);
      for (const bruto of lista(value.messages)) {
        const m = obj(bruto);
        const id = txt(m.id);
        if (!id) continue;
        const remetente = { numero: txt(m.from), userId: txt(m.from_user_id) };
        if (!remetente.numero && !remetente.userId) continue;
        const contato = contatos.find((c) => (remetente.numero && c.wa_id === remetente.numero) || (remetente.userId && c.user_id === remetente.userId)) ?? contatos[0];
        const nome = txt(obj(obj(contato).profile).name);
        const base = { id, remetente, nome, texto: null, audioId: null, botaoId: null };
        const tipo = txt(m.type);
        if (tipo === "text") saida.push({ ...base, tipo: "texto", texto: txt(obj(m.text).body) });
        else if (tipo === "audio") saida.push({ ...base, tipo: "audio", audioId: txt(obj(m.audio).id) });
        else if (tipo === "interactive") {
          const i = obj(m.interactive);
          const r = obj(i.button_reply ?? i.list_reply);
          saida.push({ ...base, tipo: "botao", botaoId: txt(r.id), texto: txt(r.title) });
        } else if (tipo === "button") {
          const b = obj(m.button);
          saida.push({ ...base, tipo: "botao", botaoId: txt(b.payload), texto: txt(b.text) });
        } else if (tipo === "image") {
          const img = obj(m.image);
          saida.push({ ...base, tipo: "imagem", midiaId: txt(img.id), legenda: txt(img.caption) });
        }
        else saida.push({ ...base, tipo: "outro" });
      }
    }
  return saida;
}

/**
 * Celular do Brasil chega no webhook sem o 9 (55 + DDD + 8 dígitos). A lista de números de teste
 * da Meta guarda com o 9, e enviar sem ele dá o erro 131030. Aqui o 9 é colocado de volta.
 */
export function numeroComNove(numero: string): string {
  const m = numero.match(/^55(\d{2})([6-9]\d{7})$/);
  return m ? `55${m[1]}9${m[2]}` : numero;
}

function destinos(r: Remetente): Obj[] {
  // "to" (número) tem preferência; sem número, a Meta aceita "recipient" com o BSUID
  if (!r.numero) return [{ recipient: r.userId }];
  const comNove = numeroComNove(r.numero);
  return comNove === r.numero ? [{ to: r.numero }] : [{ to: comNove }, { to: r.numero }];
}

class ErroEnvio extends Error {
  constructor(public status: number, public corpo: string) {
    super(`Meta recusou o envio (${status}): ${corpo.slice(0, 300)}`);
  }
}

/** Envia para o primeiro formato do número; se a Meta disser que o número não está na lista (131030), tenta o outro. */
async function enviar(para: Remetente, corpo: Obj) {
  const opcoes = destinos(para);
  for (let i = 0; i < opcoes.length; i++) {
    try {
      return await postar({ ...opcoes[i], ...corpo });
    } catch (e) {
      if (!(e instanceof ErroEnvio && e.corpo.includes("131030") && i < opcoes.length - 1)) throw e;
      console.warn(`[whatsapp] 131030 para ${mascarar((opcoes[i].to as string) ?? null)}; tentando o outro formato do número`);
    }
  }
}

async function postar(corpo: Obj) {
  const token = process.env.WHATSAPP_TOKEN;
  const numeroId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !numeroId) throw new Error("WHATSAPP_TOKEN ou WHATSAPP_PHONE_NUMBER_ID não configurados.");
  const r = await fetch(graph(`${numeroId}/messages`), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...corpo }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new ErroEnvio(r.status, await r.text());
  const destinoLog = (corpo.to as string | undefined) ?? (corpo.recipient as string | undefined) ?? null;
  console.log(`[whatsapp] resposta enviada para ${mascarar(destinoLog)}`);
}

/** WhatsApp aceita até 4096 caracteres por mensagem de texto. */
export function enviarTexto(para: Remetente, texto: string) {
  return enviar(para, { type: "text", text: { preview_url: false, body: texto.slice(0, 4000) } });
}

/** Até 3 botões de resposta (título com no máximo 20 caracteres). */
export function enviarBotoes(para: Remetente, texto: string, botoes: { id: string; titulo: string }[]) {
  return enviar(para, {
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: texto.slice(0, 1000) },
      action: { buttons: botoes.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.titulo.slice(0, 20) } })) },
    },
  });
}

/** Baixa um áudio ou foto recebido: 1) pega a URL temporária pelo id, 2) baixa com o token. */
export async function baixarMidia(id: string): Promise<{ mime: string; base64: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) throw new Error("WHATSAPP_TOKEN não configurado.");
  const auth = { Authorization: `Bearer ${token}` };
  const info = await fetch(graph(encodeURIComponent(id)), { headers: auth, signal: AbortSignal.timeout(15_000) });
  if (!info.ok) throw new Error(`Meta não achou a mídia (${info.status}).`);
  const { url, mime_type } = (await info.json()) as { url?: string; mime_type?: string };
  if (!url) throw new Error("Meta não devolveu a URL da mídia.");
  const arq = await fetch(url, { headers: auth, signal: AbortSignal.timeout(20_000) });
  if (!arq.ok) throw new Error(`Falha ao baixar a mídia (${arq.status}).`);
  const bytes = Buffer.from(await arq.arrayBuffer());
  if (bytes.length > 15 * 1024 * 1024) throw new Error("Arquivo grande demais.");
  return { mime: (mime_type ?? "audio/ogg").split(";")[0].trim(), base64: bytes.toString("base64") };
}

/** Esconde o meio do número nos logs: 5586•••••4598 */
export const mascarar = (v: string | null) => (v ? (v.length > 6 ? `${v.slice(0, 4)}•••${v.slice(-4)}` : "•••") : "-");

/** Uma linha para o log: mensagens (tipo e remetente) e status de entrega (com o erro da Meta, se houver). */
export function resumoPayload(payload: unknown): string {
  const partes: string[] = [];
  for (const entry of lista(obj(payload).entry))
    for (const change of lista(obj(entry).changes)) {
      const value = obj(obj(change).value);
      for (const m of lista(value.messages).map(obj))
        partes.push(`mensagem ${txt(m.type) ?? "?"} de ${mascarar(txt(m.from))}${m.from_user_id ? ` (${mascarar(txt(m.from_user_id))})` : ""}`);
      for (const st of lista(value.statuses).map(obj)) {
        const erro = lista(st.errors).map(obj)[0];
        partes.push(`status ${txt(st.status) ?? "?"} para ${mascarar(txt(st.recipient_id))}${erro ? ` ERRO ${erro.code}: ${txt(erro.title) ?? txt(erro.message) ?? ""}` : ""}`);
      }
      if (!lista(value.messages).length && !lista(value.statuses).length) partes.push(`evento ${txt(obj(change).field) ?? "?"} sem mensagem`);
    }
  return partes.join("; ") || "payload vazio";
}
