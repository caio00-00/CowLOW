import { after } from "next/server";
import { assinaturaValida, lerMensagens, resumoPayload } from "@/lib/whatsapp/meta";
import { processarMensagem } from "@/lib/whatsapp/bot";

export const maxDuration = 120;

/** Verificação do webhook (Meta → Configuração do webhook → Verificar e salvar). */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const esperado = process.env.WHATSAPP_VERIFY_TOKEN;
  if (esperado && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === esperado)
    return new Response(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  return new Response("Token de verificação não confere.", { status: 403 });
}

/** Mensagens recebidas. Responde 200 na hora (a Meta reenvia se demorar) e processa depois. */
export async function POST(req: Request) {
  const segredo = process.env.WHATSAPP_APP_SECRET;
  if (!segredo) {
    console.error("WHATSAPP_APP_SECRET não configurado: mensagens recusadas.");
    return new Response("Bot não configurado.", { status: 500 });
  }
  const bruto = await req.text();
  if (!assinaturaValida(bruto, req.headers.get("x-hub-signature-256"), segredo)) {
    console.warn(`[whatsapp] POST recusado: assinatura inválida (${bruto.length} bytes). Confira WHATSAPP_APP_SECRET = App secret do MESMO app da Meta.`);
    return new Response("Assinatura inválida.", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(bruto);
  } catch {
    return new Response("JSON inválido.", { status: 400 });
  }
  const mensagens = lerMensagens(payload);
  console.log(`[whatsapp] POST recebido: ${resumoPayload(payload)}`);
  if (mensagens.length)
    after(async () => {
      for (const m of mensagens) {
        try {
          await processarMensagem(m);
        } catch (e) {
          console.error("[whatsapp] erro fora do bot", e);
        }
      }
    });
  return new Response("ok", { status: 200 });
}
