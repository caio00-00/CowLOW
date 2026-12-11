/**
 * Regras puras do bot (sem banco, sem rede): o que a mensagem quer dizer e os textos de resposta.
 * Testadas em intencao.test.ts.
 */
import { interpretarFrase, normalizarNumeros, semAcento, type LancamentoInterpretado } from "../interpretar";
import type { Resumo, Semana } from "../calculos";
import { NOME_CATEGORIA } from "../tipos";
import { analiseFotoAtiva } from "../recursos";

export type Intencao =
  | { tipo: "menu" }
  | { tipo: "custo" }
  | { tipo: "sair" }
  | { tipo: "codigo"; codigo: string }
  | { tipo: "confirmar" }
  | { tipo: "cancelar" }
  | { tipo: "corrigir"; frase: string }
  | { tipo: "valor"; valor: number }
  | { tipo: "registro"; lancamento: LancamentoInterpretado }
  | { tipo: "pergunta"; texto: string };

const limpar = (t: string) => semAcento(t).replace(/[!.,;:?"“”]+/g, " ").replace(/\s+/g, " ").trim();

const SIM = /^(sim|s|ss|isso|isso mesmo|pode|pode salvar|salva|salvar|sim salvar|sim salva|confirmo|confirma|confirmar|certo|ta certo|esta certo|correto|ok|okay|beleza|blz|positivo|e isso|isso ai)( (pode salvar|salva|obrigado|por favor))?$/;
const NAO = /^(nao|n|cancela|cancelar|cancele|apaga|esquece|deixa|deixa pra la|nao salva|nao salvar|errado|ta errado|esta errado)( (cancela|obrigado|por favor))?$/;
const PERGUNTA = /^(quanto|quantos|quantas|como|qual|quais|por que|porque|pq|o que|onde|quando|devo|posso|vale a pena|e bom|sera)\b/;

export function ehPerguntaDeCusto(t: string): boolean {
  const s = limpar(t);
  return /^(custo|meu custo|ver custo|custos|resumo)$/.test(s) ||
    /\bquanto\b.*\b(custa|custando|ta custando|esta custando|sai|saindo|ta saindo|gastando)\b.*\blitro\b/.test(s) ||
    /\bcusto (do|de) (meu )?litro\b/.test(s) ||
    /\b(to|estou|tou) (tendo )?(lucro|prejuizo)\b/.test(s);
}

export function decidirIntencao(texto: string, opts: { temPendente: boolean; faltaValor?: boolean; hoje?: Date }): Intencao {
  const s = limpar(texto);
  if (/^\d{6}$/.test(s.replace(/\s/g, ""))) return { tipo: "codigo", codigo: s.replace(/\s/g, "") };
  if (/^(menu|oi|ola|ajuda|inicio|comecar|bom dia|boa tarde|boa noite|opa|e ai)$/.test(s)) return { tipo: "menu" };
  if (/^(sair|desconectar|desvincular)$/.test(s)) return { tipo: "sair" };
  if (ehPerguntaDeCusto(texto)) return { tipo: "custo" };

  if (opts.temPendente) {
    if (SIM.test(s)) return { tipo: "confirmar" };
    if (NAO.test(s)) return { tipo: "cancelar" };
    // "não, foram 180 litros" / "na verdade foi 650 reais" → correção do registro pendente
    const correcao = s.match(/^(nao|na verdade|errado|corrige|corrigir|corrigindo)\b(.*)$/);
    if (correcao && /\d/.test(normalizarNumeros(correcao[2]))) return { tipo: "corrigir", frase: correcao[2].trim() };
    // só um valor ("600", "600 reais") quando o registro está esperando o valor
    if (opts.faltaValor) {
      const n = normalizarNumeros(s).match(/^(?:r\$ )?(\d+(?:\.\d+)?)( reais| real| conto| contos)?$/);
      if (n) return { tipo: "valor", valor: parseFloat(n[1]) };
    }
  }

  if (!PERGUNTA.test(s) && !texto.includes("?")) {
    const l = interpretarFrase(texto, opts.hoje);
    if (l.tipo) return { tipo: "registro", lancamento: l };
  }
  return { tipo: "pergunta", texto: texto.trim() };
}

/** Aplica "não, foram 180 litros" ou "foi 650 reais" sobre o registro pendente. */
export function aplicarCorrecao(atual: LancamentoInterpretado, frase: string, hoje?: Date): LancamentoInterpretado {
  const novo = interpretarFrase(frase, hoje);
  const s = normalizarNumeros(frase);
  const r: LancamentoInterpretado = { ...atual };
  if (novo.litros !== null) r.litros = novo.litros;
  if (novo.valor !== null) r.valor = novo.valor;
  else if (novo.litros === null) {
    // número solto: vale como litros no registro de leite e como valor nos demais
    const n = s.match(/(\d+(?:\.\d+)?)/);
    if (n) {
      if (atual.tipo === "leite") r.litros = parseFloat(n[1]);
      else r.valor = parseFloat(n[1]);
    }
  }
  if (novo.quantidade !== null) {
    r.quantidade = novo.quantidade;
    r.unidade = novo.unidade;
  }
  if (novo.tipo === "gasto" && novo.categoria && novo.categoria !== "outros") r.categoria = novo.categoria;
  if (/\b(ontem|anteontem)\b/.test(s)) r.data = novo.data;
  return recalcularFaltando(r);
}

export function recalcularFaltando(l: LancamentoInterpretado): LancamentoInterpretado {
  const faltando: string[] = [];
  if (!l.tipo) faltando.push("tipo");
  if ((l.tipo === "gasto" || l.tipo === "venda") && l.valor === null) faltando.push("valor");
  if (l.tipo === "leite" && l.litros === null) faltando.push("litros");
  return { ...l, faltando };
}

export const reais = (v: number | null | undefined) =>
  v === null || v === undefined ? "sem dado" : `R$ ${v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
const litros = (v: number) => `${String(Math.round(v * 10) / 10).replace(".", ",")} litros`;
const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Texto curto do que o bot entendeu, para o produtor confirmar. */
export function textoEntendido(l: LancamentoInterpretado, hojeIso: string): string {
  const quando = l.data === hojeIso ? "hoje" : dataCurta(l.data);
  const linhas: string[] = [];
  if (l.tipo === "leite") linhas.push(`Leite tirado: *${l.litros === null ? "?" : litros(l.litros)}* (${quando})`);
  else if (l.tipo === "venda")
    linhas.push(`Venda de leite: *${reais(l.valor)}*${l.litros !== null ? `, ${litros(l.litros)}` : ""} (${quando})`);
  else if (l.tipo === "gasto") {
    const cat = NOME_CATEGORIA[l.categoria ?? "outros"].split(" (")[0];
    const qtd = l.quantidade !== null ? `, ${String(l.quantidade).replace(".", ",")} ${l.unidade ?? ""}${l.quantidade > 1 && l.unidade && !/s$/.test(l.unidade) ? "s" : ""}` : "";
    linhas.push(`Gasto com ${cat.toLowerCase()}: *${l.valor === null ? "valor?" : reais(l.valor)}*${qtd.trimEnd()} (${quando})`);
  }
  return linhas.join("\n");
}

/** Resposta do CUSTO: custo do litro do mês, preço, lucro ou prejuízo, maior gasto e alerta. */
export function textoCusto(r: Resumo, nomeMes: string, semanasRecentes: Semana[]): string {
  if (r.litrosProduzidos === 0)
    return `Ainda não tenho o leite de ${nomeMes}. Mande um áudio como "tirei 172 litros hoje" depois da ordenha que eu calculo o custo do litro.`;
  const linhas = [`*Seu leite em ${nomeMes}*`, `Custo do litro: *${reais(r.custoPorLitro)}*`];
  if (r.precoMedio !== null) linhas.push(`Preço recebido: ${reais(r.precoMedio)}${r.precoUsadoEhReferencia ? " (o que você informou)" : ""}`);
  if (r.lucroPorLitro !== null) {
    const total = Math.abs(r.lucroPorLitro) * r.litrosProduzidos;
    linhas.push(
      r.lucroPorLitro >= 0
        ? `Lucro: ${reais(r.lucroPorLitro)} por litro, cerca de ${reais(total)} no mês`
        : `Prejuízo: *${reais(-r.lucroPorLitro)} por litro*, cerca de ${reais(total)} no mês`,
    );
  } else linhas.push("Para saber o lucro, registre uma venda ou informe o preço do litro no app.");
  const maior = (Object.entries(r.porCategoria) as [keyof typeof NOME_CATEGORIA, number][]).sort((a, b) => b[1] - a[1])[0];
  if (maior && maior[1] > 0 && r.gastos > 0)
    linhas.push(`Maior gasto: ${NOME_CATEGORIA[maior[0]].split(" (")[0].toLowerCase()}, ${Math.round((maior[1] / r.gastos) * 100)}% do total`);
  const ruins = semanasRecentes.filter((s) => s.prejuizo);
  if (ruins.length)
    linhas.push(`\nAtenção: ${ruins.length === 1 ? "a semana de" : "as semanas de"} ${ruins.map((s) => dataCurta(s.inicio)).join(" e ")} ${ruins.length === 1 ? "deu" : "deram"} prejuízo. Veja no app onde dá para economizar.`);
  return linhas.join("\n");
}

/** Texto do MENU do bot. A linha da foto só aparece com a análise por foto ligada (lib/recursos.ts). */
export function textoMenu(): string {
  return (
    "Sou o LacZap. Pode mandar *áudio* ou texto:\n" +
    "- \"Tirei 172 litros hoje\"\n" +
    "- \"Comprei 10 sacos de ração por 600 reais\"\n" +
    "- \"Vendi 2.400 litros por 5.880 reais\"\n" +
    "- \"Quanto tá custando meu litro?\"\n" +
    "- Qualquer dúvida sobre pasto, ração e custos\n" +
    (analiseFotoAtiva() ? "- 📷 *Foto* de vaca, úbere, ferida, carrapato, cocho, silagem ou pasto: eu digo o que pode ser e o que fazer\n" : "") +
    "\nEu sempre mostro o que entendi antes de salvar. Comandos: CUSTO, MENU, SAIR."
  );
}
