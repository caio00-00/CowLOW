"use client";
/**
 * Chamada às rotas do servidor com mensagens de erro em português claro,
 * inclusive quando a resposta não é JSON (tempo esgotado na Vercel, servidor fora do ar)
 * ou quando nem chega ao servidor (sem internet).
 */
export async function postarApi<T>(url: string, corpo: unknown, cabecalhos: Record<string, string>): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cabecalhos },
      body: JSON.stringify(corpo),
    });
  } catch {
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
    if (r.status === 504) throw new Error("A IA demorou demais e o servidor desistiu. Tente de novo; na triagem, use 2 ou 3 fotos.");
    if (r.status === 413) throw new Error("As fotos ficaram grandes demais para enviar. Use menos fotos.");
    throw new Error(`O servidor respondeu com erro (${r.status}). Tente de novo em instantes.`);
  }
  if (!r.ok) throw new Error(j.erro ?? `O servidor respondeu com erro (${r.status}). Tente de novo.`);
  return j as T;
}
