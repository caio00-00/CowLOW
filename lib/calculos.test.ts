import { describe, expect, it } from "vitest";
import { inicioDaSemana, resumir, semanas } from "./calculos";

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
    const s = semanas(ls);
    expect(s[0].inicio).toBe("2026-12-14");
    expect(s[0].prejuizo).toBe(true);
    expect(s[1].prejuizo).toBe(false);
  });
});
