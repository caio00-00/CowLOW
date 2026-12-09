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
  /** semana corrente, ainda incompleta: não gera alerta (a ração comprada na segunda distorce o custo) */
  emAndamento: boolean;
}

/** Data local de hoje no formato AAAA-MM-DD */
export function hojeISO(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Agrupa por semana e marca as semanas em que o custo por litro passou do preço recebido.
 * A semana de `hoje` fica marcada como em andamento e nunca conta como prejuízo.
 */
export function semanas(lancs: L[], precoReferencia: number | null = null, hoje: string = hojeISO()): Semana[] {
  const semanaAtual = inicioDaSemana(hoje);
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
      const emAndamento = inicio >= semanaAtual;
      const prejuizo =
        !emAndamento && resumo.custoPorLitro !== null && resumo.precoMedio !== null && resumo.custoPorLitro > resumo.precoMedio;
      return { inicio, resumo, prejuizo, emAndamento };
    });
}

// ---------------------------------------------------------------------------
// Indicadores por animal (item 3.4 do edital: custo, receita, consumo e produção por animal)
// ---------------------------------------------------------------------------

export interface LoteBase {
  nome: string;
  categoria?: string | null;
  qtd_animais: number;
}

export interface ConsumoAnimal {
  categoria: Categoria;
  unidade: string;
  quantidade: number;
  porAnimal: number;
}

export interface PorAnimal {
  totalAnimais: number;
  vacasLactacao: number;
  /** true quando nenhum lote é de vacas em lactação e usamos o rebanho todo */
  lactacaoEstimada: boolean;
  diasComLeite: number;
  /** leite produzido ÷ vacas em lactação ÷ dias com registro de leite */
  litrosPorVacaDia: number | null;
  /** valor do leite produzido (litros × preço médio) ÷ vacas em lactação */
  receitaPorVaca: number | null;
  /** todos os gastos ÷ animais do rebanho */
  custoPorAnimal: number | null;
  /** ração + volumoso ÷ animais do rebanho */
  custoAlimentacaoPorAnimal: number | null;
  /** (valor do leite − gastos) ÷ vacas em lactação */
  saldoPorVaca: number | null;
  /** quantidades de ração, volumoso e sal registradas, por animal */
  consumo: ConsumoAnimal[];
}

const LACTACAO = /lacta/i;
const COM_CONSUMO: Categoria[] = ["racao", "volumoso", "sal_mineral"];

/**
 * Divide os números do período pelo rebanho cadastrado nos lotes.
 * Produção e receita usam as vacas em lactação; custo e consumo usam o rebanho todo
 * (vaca seca e novilha também comem).
 */
export function porAnimal(
  lancs: (L & Pick<Lancamento, "quantidade" | "unidade">)[],
  lotes: LoteBase[],
  precoReferencia: number | null = null,
): PorAnimal {
  const r = resumir(lancs, precoReferencia);
  const totalAnimais = lotes.reduce((s, l) => s + Math.max(0, Number(l.qtd_animais) || 0), 0);
  const emLactacao = lotes
    .filter((l) => LACTACAO.test(l.nome) || LACTACAO.test(l.categoria ?? ""))
    .reduce((s, l) => s + Math.max(0, Number(l.qtd_animais) || 0), 0);
  const lactacaoEstimada = emLactacao === 0;
  const vacasLactacao = lactacaoEstimada ? totalAnimais : emLactacao;
  const diasComLeite = new Set(lancs.filter((l) => l.tipo === "leite" && Number(l.litros ?? 0) > 0).map((l) => l.data)).size;

  const div = (a: number | null, b: number) => (a === null || b <= 0 ? null : a / b);
  const valorLeite = r.precoMedio !== null && r.litrosProduzidos > 0 ? r.litrosProduzidos * r.precoMedio : null;

  const acum = new Map<string, ConsumoAnimal>();
  for (const l of lancs) {
    if (l.tipo !== "gasto" || !l.categoria || !COM_CONSUMO.includes(l.categoria)) continue;
    const q = Number(l.quantidade ?? 0);
    if (!(q > 0)) continue;
    const unidade = (l.unidade || "unidade").toLowerCase();
    const k = `${l.categoria}|${unidade}`;
    const atual = acum.get(k) ?? { categoria: l.categoria, unidade, quantidade: 0, porAnimal: 0 };
    atual.quantidade += q;
    acum.set(k, atual);
  }
  const consumo = totalAnimais > 0
    ? [...acum.values()].map((c) => ({ ...c, porAnimal: c.quantidade / totalAnimais }))
    : [];

  return {
    totalAnimais,
    vacasLactacao,
    lactacaoEstimada,
    diasComLeite,
    litrosPorVacaDia: vacasLactacao > 0 && diasComLeite > 0 ? r.litrosProduzidos / vacasLactacao / diasComLeite : null,
    receitaPorVaca: div(valorLeite, vacasLactacao),
    custoPorAnimal: totalAnimais > 0 && r.gastos > 0 ? r.gastos / totalAnimais : null,
    custoAlimentacaoPorAnimal: totalAnimais > 0 && r.gastosAlimentacao > 0 ? r.gastosAlimentacao / totalAnimais : null,
    saldoPorVaca: valorLeite !== null && vacasLactacao > 0 ? (valorLeite - r.gastos) / vacasLactacao : null,
    consumo,
  };
}

export function doMes<T extends L>(lancs: T[], ano: number, mes: number): T[] {
  const prefixo = `${ano}-${String(mes).padStart(2, "0")}`;
  return lancs.filter((l) => l.data.startsWith(prefixo));
}

export const reais = (v: number | null | undefined, casas = 2) =>
  v === null || v === undefined || Number.isNaN(v)
    ? "—"
    : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: casas, maximumFractionDigits: casas });

export const numero = (v: number | null | undefined, casas = 0) =>
  v === null || v === undefined ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas });
