import { describe, expect, it } from "vitest";
import { interpretarFrase, normalizarNumeros } from "./interpretar";

const HOJE = new Date(2026, 11, 10, 12, 0, 0);

describe("normalizarNumeros", () => {
  it("converte números por extenso", () => {
    expect(normalizarNumeros("mil e duzentos reais")).toBe("1200 reais");
    expect(normalizarNumeros("dois mil e quinhentos")).toBe("2500");
    expect(normalizarNumeros("seiscentos reais")).toBe("600 reais");
    expect(normalizarNumeros("cento e vinte litros")).toBe("120 litros");
    expect(normalizarNumeros("R$ 1.200,50")).toBe("r$ 1200.5");
    expect(normalizarNumeros("2 mil")).toBe("2000");
  });
});

describe("interpretarFrase", () => {
  it("critério de aceite: comprei 10 sacos de ração por 600 reais", () => {
    const r = interpretarFrase("comprei 10 sacos de ração por 600 reais", HOJE);
    expect(r).toMatchObject({ tipo: "gasto", categoria: "racao", valor: 600, quantidade: 10, unidade: "saco", data: "2026-12-10" });
    expect(r.faltando).toEqual([]);
  });

  it("entende número falado por extenso", () => {
    const r = interpretarFrase("comprei dez sacos de ração por seiscentos reais", HOJE);
    expect(r).toMatchObject({ tipo: "gasto", categoria: "racao", valor: 600, quantidade: 10 });
  });

  it("valor sem a palavra reais", () => {
    const r = interpretarFrase("comprei 10 sacos de ração por 600", HOJE);
    expect(r).toMatchObject({ tipo: "gasto", valor: 600, quantidade: 10 });
  });

  it("leite produzido", () => {
    const r = interpretarFrase("tirei 180 litros de leite hoje", HOJE);
    expect(r).toMatchObject({ tipo: "leite", litros: 180, valor: null });
  });

  it("leite de ontem", () => {
    const r = interpretarFrase("ontem a ordenha deu 175 litros", HOJE);
    expect(r).toMatchObject({ tipo: "leite", litros: 175, data: "2026-12-09" });
  });

  it("venda com preço por litro", () => {
    const r = interpretarFrase("vendi 1500 litros a 2,50 o litro", HOJE);
    expect(r).toMatchObject({ tipo: "venda", litros: 1500, valor: 3750 });
  });

  it("venda com total", () => {
    const r = interpretarFrase("o laticínio pagou 3.600 reais por 1.500 litros", HOJE);
    expect(r).toMatchObject({ tipo: "venda", litros: 1500, valor: 3600 });
  });

  it("categorias", () => {
    expect(interpretarFrase("paguei 150 reais de vacina", HOJE).categoria).toBe("saude");
    expect(interpretarFrase("comprei 2 sacos de sal mineral por 280 reais", HOJE).categoria).toBe("sal_mineral");
    expect(interpretarFrase("gastei 900 reais de silagem", HOJE).categoria).toBe("volumoso");
    expect(interpretarFrase("paguei a diarista 120 reais", HOJE).categoria).toBe("mao_de_obra");
    expect(interpretarFrase("paguei 80 reais de gasolina", HOJE).categoria).toBe("outros");
  });

  it("avisa o que faltou", () => {
    expect(interpretarFrase("comprei ração", HOJE).faltando).toContain("valor");
    expect(interpretarFrase("bom dia", HOJE).faltando).toContain("tipo");
  });
});
