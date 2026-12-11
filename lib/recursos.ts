/**
 * Liga e desliga partes do app sem apagar código.
 * Análise por foto (vaca, úbere, ferida, carrapato, cocho, silagem, fezes): desligada por enquanto.
 * Para voltar, defina NEXT_PUBLIC_ANALISE_FOTO=1 na Vercel (e no .env.local) e faça um novo deploy.
 * A triagem do pasto por foto (Pasto → triagem) continua ligada sempre.
 */
export function analiseFotoAtiva(): boolean {
  return process.env.NEXT_PUBLIC_ANALISE_FOTO === "1";
}
