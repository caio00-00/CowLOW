import { after } from "next/server";
import { configurado, lerMensagem, segredoValido } from "@/lib/telegram/api";
import { processarTelegram } from "@/lib/telegram/bot";

export const maxDuration = 120;

/** Mensagens do bot no Telegram (webhook). Responde 200 na hora (o Telegram reenvia se demorar) e processa depois. */
export async function POST(req: Request) {
  if (!configurado()) {
    console.error("[telegram] faltam TELEGRAM_BOT_TOKEN ou TELEGRAM_WEBHOOK_SECRET na Vercel: mensagens recusadas.");
    return new Response("Bot não configurado.", { status: 500 });
  }
  if (!segredoValido(req.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    console.warn("[telegram] POST recusado: segredo inválido. Confira TELEGRAM_WEBHOOK_SECRET = secret_token do setWebhook.");
    return new Response("Segredo inválido.", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return new Response("JSON inválido.", { status: 400 });
  }
  const m = lerMensagem(payload);
  console.log(`[telegram] POST recebido: ${m ? m.tipo : "evento ignorado"}`);
  if (m)
    after(async () => {
      try {
        await processarTelegram(m);
      } catch (e) {
        console.error("[telegram] erro fora do bot", e);
      }
    });
  return new Response("ok", { status: 200 });
}

/** Abrir no navegador só confirma que a rota existe (o Telegram usa o POST). */
export function GET() {
  return new Response(configurado() ? "LacZap Telegram: ok" : "LacZap Telegram: faltam TELEGRAM_BOT_TOKEN ou TELEGRAM_WEBHOOK_SECRET", { status: 200 });
}
