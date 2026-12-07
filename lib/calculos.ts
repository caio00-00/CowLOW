/**
 * Cálculos do painel (seção "Cálculos principais" do documento):
 *  - Custo por litro = soma dos gastos ÷ soma dos litros produzidos
 *  - Custo de alimentação por litro = gastos de ração e volumoso ÷ litros
 *  - Lucro por litro = preço médio recebido − custo por litro
 *  - Alerta: custo por litro acima do preço recebido em uma semana
 */
import type { Categoria, Lancamento } from "./tipos";

type L = Pick<Lancamento, "tipo" | "categoria" | "valor" | "litros" | "data">;

export interface Resumo {
  gastos: number;
  gastosAlimentacao: number;
  litrosProduzidos: number;
  litrosVendidos: number;
  receita: number;
  custoPorLitro: number | null;
  custoAlimentacaoPorLitro: number | null;
  precoMedio: number | null;
  precoUsadoEhReferencia: boolean;
  lucroPorLitro: number | null;
  porCategoria: Record<Categoria, number>;
}

const ALIMENTACAO: Categoria[] = ["racao", "volumoso"];

export function resumir(lancs: L[], precoReferencia: number | null = null): Resumo {
  const porCategoria: Record<Categoria, number> = {
    racao: 0, volumoso: 0, sal_mineral: 0, saude: 0, mao_de_obra: 0, outros: 0,
  };
  let gastos = 0, gastosAlimentacao = 0, litrosProduzidos = 0, litrosVendidos = 0, receita = 0;
  for (const l of lancs) {
    const valor = Number(l.valor ?? 0);
    const litros = Number(l.litros ?? 0);
    if (l.tipo === "gasto") {
      gastos += valor;
      const c = (l.categoria ?? "outros") as Categoria;
      porCategoria[c] += valor;
      if (ALIMENTACAO.includes(c)) gastosAlimentacao += valor;
    } else if (l.tipo === "leite") {
      litrosProduzidos += litros;
    } else if (l.tipo === "venda") {
      receita += valor;
      litrosVendidos += litros;
    }
  }
  const custoPorLitro = litrosProduzidos > 0 ? gastos / litrosProduzidos : null;
  const custoAlimentacaoPorLitro = litrosProduzidos > 0 ? gastosAlimentacao / litrosProduzidos : null;
  let precoMedio = litrosVendidos > 0 ? receita / litrosVendidos : null;
  let precoUsadoEhReferencia = false;
  if (precoMedio === null && precoReferencia) {
    precoMedio = precoReferencia;
    precoUsadoEhReferencia = true;
  }
  const lucroPorLitro = precoMedio !== null && custoPorLitro !== null ? precoMedio - custoPorLitro : null;
  return {
    gastos, gastosAlimentacao, litrosProduzidos, litrosVendidos, receita,
    custoPorLitro, custoAlimentacaoPorLitro, precoMedio, precoUsadoEhReferencia, lucroPorLitro, porCategoria,
  };
}

/** Segunda-feira da semana da data (AAAA-MM-DD) */
export function inicioDaSemana(dataISO: string): string {
  const [a, m, d] = dataISO.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  const dia = dt.getUTCDay(); // 0 = domingo
  dt.setUTCDate(dt.getUTCDate() - ((dia + 6) % 7));
  return dt.toISOString().slice(0, 10);
}

export interface Semana {
  inicio: string;
  resumo: Resumo;
  prejuizo: boolean;
}

/** Agrupa por semana e marca as semanas em que o custo por litro passou do preço recebido. */
export function semanas(lancs: L[], precoReferencia: number | null = null): Semana[] {
  const grupos = new Map<string, L[]>();
  for (const l of lancs) {
    const k = inicioDaSemana(l.data);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k)!.push(l);
  }
  // preço médio geral serve de referência para semanas sem venda
  const geral = resumir(lancs, precoReferencia).precoMedio;
  return [...grupos.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([inicio, ls]) => {
      const resumo = resumir(ls, geral);
      const prejuizo =
        resumo.custoPorLitro !== null && resumo.precoMedio !== null && resumo.custoPorLitro > resumo.precoMedio;
      return { inicio, resumo, prejuizo };
    });
}

export function doMes(lancs: L[], ano: number, mes: number) {
  const prefixo = `${ano}-${String(mes).padStart(2, "0")}`;
  return lancs.filter((l) => l.data.startsWith(prefixo));
}

export const reais = (v: number | null | undefined, casas = 2) =>
  v === null || v === undefined || Number.isNaN(v)
    ? "—"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });

export const numero = (v: number | null | undefined, casas = 0) =>
  v === null || v === undefined ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
