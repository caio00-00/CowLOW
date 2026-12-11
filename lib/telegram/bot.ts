import "server-only";
/** O bot do LacZap no Telegram: o mesmo núcleo do WhatsApp (lib/whatsapp/bot.ts), com o envio do Telegram. */
import { processarMensagemCanal, type CanalBot } from "../whatsapp/bot";
import { baixarMidia, digitando, enviarBotoes, enviarTexto, fecharBotoes, type MensagemTelegram } from "./api";

export const CANAL_TELEGRAM: CanalBot = {
  nome: "telegram",
  rotulo: "Telegram",
  oQue: "Telegram",
  coluna: "telegram_id",
  colunaData: "telegram_vinculado_em",
  prefixo: "tg:",
  enviarTexto,
  enviarBotoes,
  baixarMidia,
  digitando,
};

export async function processarTelegram(m: MensagemTelegram): Promise<void> {
  if (m.callbackId) await fecharBotoes(m.remetente, m.callbackId, m.mensagemBotoes);
  await processarMensagemCanal(m, CANAL_TELEGRAM);
}
