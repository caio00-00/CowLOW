import { describe, expect, it } from "vitest";
import { inicioDaSemana, porAnimal, resumir, semanas } from "./calculos";

// Conferido à mão:
// gastos: ração 600 + silagem 400 + vacina 200 = 1200 ; alimentação = 1000
// leite: 300 + 300 = 600 L
// custo/L = 1200/600 = 2,00 ; alimentação/L = 1000/600 = 1,6667
// venda: 500 L por 1250 → preço médio 2,50 ; lucro/L = 0,50
const base = [
  { tipo: "gasto", categoria: "racao", valor: 600, litros: null, data: "2026-12-07" },
  { tipo: "gasto", categoria: "volumoso", valor: 400, litros: null, data: "2026-12-08" },
  { tipo: "gasto", categoria: "saude", valor: 200, litros: null, data: "2026-12-08" },
  { tipo: "leite", categoria: null, valor: null, litros: 300, data: "2026-12-07" },
  { tipo: "leite", categoria: null, valor: null, litros: 300, data: "2026-12-08" },
  { tipo: "venda", categoria: null, valor: 1250, litros: 500, data: "2026-12-09" },
] as const;

describe("resumir", () => {
  it("bate com a conta feita à mão", () => {
    const r = resumir([...base]);
    expect(r.gastos).toBe(1200);
    expect(r.litrosProduzidos).toBe(600);
    expect(r.custoPorLitro).toBeCloseTo(2.0, 4);
    expect(r.custoAlimentacaoPorLitro).toBeCloseTo(1.6667, 4);
    expect(r.precoMedio).toBeCloseTo(2.5, 4);
    expect(r.lucroPorLitro).toBeCloseTo(0.5, 4);
  });
  it("sem leite não divide por zero", () => {
    expect(resumir([{ tipo: "gasto", categoria: "racao", valor: 10, litros: null, data: "2026-12-01" }]).custoPorLitro).toBeNull();
  });
  it("usa preço de referência quando não há venda", () => {
    const r = resumir([{ tipo: "leite", categoria: null, valor: null, litros: 100, data: "2026-12-01" }], 2.4);
    expect(r.precoMedio).toBe(2.4);
    expect(r.precoUsadoEhReferencia).toBe(true);
  });
});

describe("semanas e alerta", () => {
  it("segunda-feira da semana", () => {
    expect(inicioDaSemana("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(inicioDaSemana("2026-12-07")).toBe("2026-12-07");
  });
  it("marca prejuízo quando custo/L > preço recebido", () => {
    const ls = [
      ...base,
      // semana seguinte: gasto 1500 / 500 L = 3,00 > 2,50 → prejuízo
      { tipo: "gasto", categoria: "racao", valor: 1500, litros: null, data: "2026-12-14" },
      { tipo: "leite", categoria: null, valor: null, litros: 500, data: "2026-12-15" },
    ] as never[];
    const s = semanas(ls, null, "2026-12-28");
    expect(s[0].inicio).toBe("2026-12-14");
    expect(s[0].prejuizo).toBe(true);
    expect(s[1].prejuizo).toBe(false);
  });
});

describe("semana em andamento", () => {
  // segunda 07/12: ração 600 e só 1 dia de leite (60 L) → custo 10,00/L, mas a semana não acabou
  const ls = [
    { tipo: "gasto", categoria: "racao", valor: 600, litros: null, data: "2026-12-07" },
    { tipo: "leite", categoria: null, valor: null, litros: 60, data: "2026-12-07" },
  ] as never[];
  it("não gera alerta na semana corrente", () => {
    const s = semanas(ls, 2.5, "2026-12-08");
    expect(s[0].emAndamento).toBe(true);
    expect(s[0].prejuizo).toBe(false);
  });
  it("gera alerta depois que a semana fecha", () => {
    const s = semanas(ls, 2.5, "2026-12-14");
    expect(s[0].emAndamento).toBe(false);
    expect(s[0].prejuizo).toBe(true);
  });
});

describe("por animal (item 3.4)", () => {
  // rebanho: 10 em lactação + 5 secas = 15 animais
  // leite 600 L em 2 dias → 600 / 10 / 2 = 30 L por vaca/dia
  // valor do leite = 600 × 2,50 = 1500 → 150 por vaca ; gastos 1200 / 15 = 80 por animal
  // alimentação 1000 / 15 = 66,67 ; saldo (1500 − 1200) / 10 = 30 por vaca
  const lotes = [
    { nome: "Vacas em lactação", qtd_animais: 10 },
    { nome: "Vacas secas", qtd_animais: 5 },
  ];
  const ls = [
    ...base.map((l) => ({ ...l })),
    { tipo: "gasto", categoria: "racao", valor: 0, litros: null, quantidade: 30, unidade: "saco", data: "2026-12-07" },
  ] as never[];
  it("bate com a conta feita à mão", () => {
    const a = porAnimal(ls, lotes);
    expect(a.totalAnimais).toBe(15);
    expect(a.vacasLactacao).toBe(10);
    expect(a.lactacaoEstimada).toBe(false);
    expect(a.litrosPorVacaDia).toBeCloseTo(30, 4);
    expect(a.receitaPorVaca).toBeCloseTo(150, 4);
    expect(a.custoPorAnimal).toBeCloseTo(80, 4);
    expect(a.custoAlimentacaoPorAnimal).toBeCloseTo(66.6667, 3);
    expect(a.saldoPorVaca).toBeCloseTo(30, 4);
    expect(a.consumo).toEqual([{ categoria: "racao", unidade: "saco", quantidade: 30, porAnimal: 2 }]);
  });
  it("sem lote de lactação usa o rebanho todo e avisa", () => {
    const a = porAnimal(ls, [{ nome: "Rebanho", qtd_animais: 20 }]);
    expect(a.vacasLactacao).toBe(20);
    expect(a.lactacaoEstimada).toBe(true);
  });
  it("sem lotes não divide por zero", () => {
    const a = porAnimal(ls, []);
    expect(a.custoPorAnimal).toBeNull();
    expect(a.litrosPorVacaDia).toBeNull();
    expect(a.consumo).toEqual([]);
  });
});
