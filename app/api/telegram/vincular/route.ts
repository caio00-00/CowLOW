import { randomInt } from "node:crypto";
import { dbAdmin, ErroHttp, respostaErro, usuarioDaRequisicao } from "@/lib/servidor";

/** Gera o código de 6 números (vale 15 minutos) que o produtor manda ao bot do Telegram para conectar a conta. */
export async function POST(req: Request) {
  try {
    const { user } = await usuarioDaRequisicao(req);
    const bot = (process.env.NEXT_PUBLIC_TELEGRAM_BOT ?? "").replace(/^@/, "").trim();
    if (!bot) throw new ErroHttp(500, "O bot do Telegram não está configurado (NEXT_PUBLIC_TELEGRAM_BOT na Vercel).");
    const db = dbAdmin();
    // mesma tabela de códigos do WhatsApp: o código vale no canal em que for enviado
    await db.from("whatsapp_codigos").delete().eq("usuario_id", user.id);
    await db.from("whatsapp_codigos").delete().lt("expira_em", new Date().toISOString());
    const expira = new Date(Date.now() + 15 * 60_000).toISOString();
    for (let tentativa = 0; tentativa < 5; tentativa++) {
      const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const { error } = await db.from("whatsapp_codigos").insert({ codigo, usuario_id: user.id, expira_em: expira });
      if (!error) return Response.json({ codigo, expira_em: expira, bot });
      if (error.code !== "23505") throw error;
    }
    throw new ErroHttp(500, "Não consegui gerar o código. Tente de novo.");
  } catch (e) {
    return respostaErro(e);
  }
}
