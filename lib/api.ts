"use client";
import { cabecalhoAuth } from "./supabase";
/**
 * Chamada às rotas do servidor com mensagens de erro em português claro,
 * inclusive quando a resposta não é JSON (tempo esgotado na Vercel, servidor fora do ar)
 * ou quando nem chega ao servidor (sem internet).
 */
export async function postarApi<T>(url: string, corpo: unknown): Promise<T> {
  const enviar = async (renovar: boolean) => {
    const cabecalhos = await cabecalhoAuth(renovar);
    if (!cabecalhos.Authorization) throw new Error("Sua sessão acabou. Toque em Propriedade e conta, saia e entre de novo.");
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cabecalhos },
      body: JSON.stringify(corpo),
    });
  };
  let r: Response;
  try {
    r = await enviar(false);
    // token vencido: renova e tenta mais uma vez antes de mostrar erro
    if (r.status === 401) r = await enviar(true);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Sua sessão")) throw e;
    throw new Error(
      typeof navigator !== "undefined" && !navigator.onLine
        ? "Sem internet. A IA só funciona conectada; tente de novo quando voltar o sinal."
        : "Não consegui falar com o servidor. Confira a internet e tente de novo.",
    );
  }
  let j: { erro?: string } & Record<string, unknown>;
  try {
    j = await r.json();
  } catch {
    if (r.status === 401) throw new Error("O site está protegido na Vercel (Deployment Protection). Em Settings → Deployment Protection, desligue a proteção do domínio de produção.");
    if (r.status === 504) throw new Error("A IA demorou demais e o servidor desistiu. Tente de novo; na triagem, use 2 ou 3 fotos.");
    if (r.status === 413) throw new Error("As fotos ficaram grandes demais para enviar. Use menos fotos.");
    throw new Error(`O servidor respondeu com erro (${r.status}). Tente de novo em instantes.`);
  }
  if (r.status === 401) throw new Error(`${j.erro ?? "Sessão não reconhecida."} Se repetir, saia da conta e entre de novo.`);
  if (!r.ok) throw new Error(j.erro ?? `O servidor respondeu com erro (${r.status}). Tente de novo.`);
  return j as T;
}
