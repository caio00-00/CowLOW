/**
 * Transforma uma frase falada ou digitada em um lançamento.
 * Ex.: "comprei 10 sacos de ração por 600 reais" → gasto, ração, R$ 600, 10 sacos.
 * O resultado SEMPRE é mostrado ao produtor para confirmar ou corrigir antes de salvar.
 */
import type { Categoria, TipoLancamento } from "./tipos";

export interface LancamentoInterpretado {
  tipo: TipoLancamento | null;
  categoria: Categoria | null;
  valor: number | null;
  litros: number | null;
  quantidade: number | null;
  unidade: string | null;
  data: string; // AAAA-MM-DD
  faltando: string[]; // o que o app não conseguiu entender
}

const UNIDADES: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7,
  oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14,
  quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30,
  quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100,
  cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400,
  quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900,
  novecentas: 900,
};

export function semAcento(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** "mil e duzentos" → "1200"; "dois mil" → "2000"; "2 mil" → "2000"; "1.200,50" → "1200.50" */
export function normalizarNumeros(frase: string): string {
  let s = semAcento(frase)
    .replace(/r\$\s*/g, "r$ ")
    .replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2") // 1.200 → 1200
    .replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2"); // 2,50 → 2.50

  const tokens = s.split(/\s+/);
  const saida: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    const ehNumero = (x: string | undefined) =>
      x !== undefined && (x in UNIDADES || x === "mil" || /^\d+(\.\d+)?$/.test(x));
    if (ehNumero(t)) {
      let total = 0;
      let atual = 0;
      let consumiu = false;
      while (i < tokens.length) {
        const x = tokens[i];
        if (x === "e" && consumiu && ehNumero(tokens[i + 1]) && tokens[i + 1] !== "mil") {
          i++;
          continue;
        }
        if (x === "mil") {
          total += (atual || 1) * 1000;
          atual = 0;
        } else if (x in UNIDADES) {
          atual += UNIDADES[x];
        } else if (/^\d+(\.\d+)?$/.test(x) && !consumiu) {
          atual += parseFloat(x);
        } else break;
        consumiu = true;
        i++;
      }
      const v = total + atual;
      saida.push(String(Math.round(v * 100) / 100));
      continue;
    }
    saida.push(t);
    i++;
  }
  return saida.join(" ").replace(/\s+/g, " ").trim();
}

const PALAVRAS_CATEGORIA: [Categoria, RegExp][] = [
  ["sal_mineral", /\b(sal|mineral|mineralizado)\b/],
  ["racao", /\b(racao|racoes|farelo|milho|concentrado|soja|nucleo|fuba|caroco|polpa)\b/],
  ["volumoso", /\b(silagem|capim|feno|cana|volumoso|pre.?secado|napier|capineira|pasto|adubo|calcario|semente)/],
  ["saude", /\b(vacina|remedio|veterinari|vermifug|carrapat|antibiotic|medicament|mastite|injecao|exame)/],
  ["mao_de_obra", /\b(diarista|diaria|salario|peao|funcionari|mao de obra|ajudante|empregado|ordenhador)/],
];

function hojeISO(base = new Date()) {
  const d = new Date(base.getTime() - base.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 10);
}

function diasAtras(n: number, base = new Date()) {
  const d = new Date(base);
  d.setDate(d.getDate() - n);
  return hojeISO(d);
}

const NUM = "(\\d+(?:\\.\\d+)?)";

export function interpretarFrase(frase: string, hoje = new Date()): LancamentoInterpretado {
  const s = normalizarNumeros(frase);
  const r: LancamentoInterpretado = {
    tipo: null, categoria: null, valor: null, litros: null, quantidade: null, unidade: null,
    data: hojeISO(hoje), faltando: [],
  };

  if (/\banteontem\b/.test(s)) r.data = diasAtras(2, hoje);
  else if (/\bontem\b/.test(s)) r.data = diasAtras(1, hoje);

  const temDinheiro = /\b(reais|real|conto|contos)\b|r\$/.test(s);
  const mLitros = s.match(new RegExp(`${NUM}\\s*(litros?|l)\\b`));
  if (mLitros) r.litros = parseFloat(mLitros[1]);

  // Tipo
  if (/\b(vendi|vendemos|vendeu|entreguei|entregamos|recebi|recebemos|pagou|laticinio pagou)\b/.test(s) &&
      (r.litros !== null || /\bleite\b|laticinio|cooperativa/.test(s))) {
    r.tipo = "venda";
  } else if (r.litros !== null && !temDinheiro && !/\b(comprei|paguei|gastei)\b/.test(s)) {
    r.tipo = "leite";
  } else if (/\b(comprei|compramos|paguei|pagamos|gastei|gastamos|custou|conta de)\b/.test(s) || temDinheiro) {
    r.tipo = "gasto";
  } else if (/\b(leite|ordenha|tirei|tiramos)\b/.test(s) && r.litros !== null) {
    r.tipo = "leite";
  }

  // Valor em dinheiro
  const mPrecoLitro = s.match(new RegExp(`(?:a|por|de)\\s*(?:r\\$\\s*)?${NUM}\\s*(?:reais\\s*)?(?:o|por|cada)\\s*litro`));
  const mReais = s.match(new RegExp(`(?:r\\$\\s*)${NUM}|${NUM}\\s*(?:reais|real|conto|contos)\\b`));
  const mPor = s.match(new RegExp(`\\b(?:por|de|total de|deu)\\s+${NUM}(?!\\s*(?:litros?|sacos?|kg|quilos?|fardos?|toneladas?|doses?|frascos?))`));

  if (r.tipo === "venda" && mPrecoLitro && r.litros !== null) {
    r.valor = Math.round(r.litros * parseFloat(mPrecoLitro[1]) * 100) / 100;
  } else if (mReais) {
    r.valor = parseFloat(mReais[1] ?? mReais[2]);
  } else if (mPor && r.tipo !== "leite") {
    r.valor = parseFloat(mPor[1]);
  }

  // Quantidade comprada
  if (r.tipo === "gasto") {
    const mQtd = s.match(new RegExp(`${NUM}\\s*(sacos?|kg|quilos?|fardos?|toneladas?|doses?|frascos?|diarias?|cargas?)\\b`));
    if (mQtd) {
      r.quantidade = parseFloat(mQtd[1]);
      r.unidade = mQtd[2].replace(/s$/, "").replace("quilo", "kg").replace(/^diaria$/, "diária");
    }
    for (const [cat, re] of PALAVRAS_CATEGORIA) {
      if (re.test(s)) {
        r.categoria = cat;
        break;
      }
    }
    if (!r.categoria) r.categoria = "outros";
    r.litros = null;
  }

  if (!r.tipo) r.faltando.push("tipo");
  if ((r.tipo === "gasto" || r.tipo === "venda") && r.valor === null) r.faltando.push("valor");
  if ((r.tipo === "leite" || r.tipo === "venda") && r.litros === null && r.tipo === "leite") r.faltando.push("litros");
  return r;
}
