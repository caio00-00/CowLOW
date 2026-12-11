import { describe, expect, it } from "vitest";
import { normalizar, notaFinalPasto, notaPasto, situacaoPorNota, textoAnaliseChat, type RespostaIA } from "./analise";
import { AVISO_LABORATORIO, AVISO_VETERINARIO } from "./tipos";

const base: RespostaIA = {
  tipo: "vaca",
  fotos_adequadas: true,
  problema_fotos: null,
  situacao: "atencao",
  resumo: "A vaca parece magra.",
  indicios: [{ titulo: "Costelas aparecendo", explicacao: "Usa a reserva do corpo.", gravidade: "moderada" }],
  nota: null,
  escore_valor: 2.4,
  escore_maximo: 5,
  escore_rotulo: "Escore corporal (ECC)",
  confianca: "media",
  motivo_confianca: "Foto boa, de lado.",
  recomenda_tecnico: false,
  profissional: "nenhum",
  urgencia: "baixa",
  proximos_passos: ["Separe as vacas magras"],
  sinais_alerta: ["Parar de comer"],
  impacto: "Vaca magra dá menos leite.",
};

describe("nota do pasto pelas respostas", () => {
  it("pasto sem problema nas respostas tira 100", () => {
    expect(notaPasto({ altura: "No joelho", cor: "Verde escuro", solo_exposto: "Quase nada", descanso: "20 a 40 dias" }).nota).toBe(100);
  });
  it("capim rapado, falhas e erosão derrubam a nota e aparecem como motivo", () => {
    const n = notaPasto({ altura: "Abaixo do tornozelo", solo_exposto: "Muitas falhas", erosao: "Os dois", adubacao: "Nunca/não sei" });
    expect(n.nota).toBe(100 - 20 - 18 - 18 - 8);
    expect(n.motivos[0].texto).toBe("capim baixo");
    expect(situacaoPorNota(n.nota)).toBe("problema");
  });
  it("nota nunca fica negativa e junta 60% respostas + 40% fotos", () => {
    expect(notaPasto({ altura: "Abaixo do tornozelo", cor: "Seca/marrom", solo_exposto: "Muitas falhas", invasoras: "Muito", cupins: "Muitos", erosao: "Os dois", descanso: "Não descansa (gado direto)", adubacao: "Nunca/não sei", analise: "Nunca", lotacao: "Muitos para o tamanho" }).nota).toBe(0);
    expect(notaFinalPasto(50, 100)).toBe(70);
    expect(notaFinalPasto(50, null)).toBe(50);
    expect(notaFinalPasto(50, 180)).toBe(70);
  });
});

describe("travas sobre a resposta da IA", () => {
  it("animal: aviso do veterinário, escore arredondado a 0,25, profissional padrão", () => {
    const r = normalizar({ ...base, confianca: "baixa" });
    expect(r.aviso).toBe(AVISO_VETERINARIO);
    expect(r.escore).toEqual({ valor: 2.5, maximo: 5, rotulo: "Escore corporal (ECC)" });
    expect(r.recomenda_tecnico).toBe(true); // confiança baixa
    expect(r.profissional).toBe("veterinario");
  });
  it("sinal grave vira problema, urgência média e recomenda profissional", () => {
    const r = normalizar({ ...base, situacao: "bom", indicios: [{ titulo: "Bicheira", explicacao: "Larvas.", gravidade: "grave" }] });
    expect(r).toMatchObject({ situacao: "problema", urgencia: "media", recomenda_tecnico: true });
  });
  it("escore fora da escala é descartado; tipo escolhido pelo produtor vale", () => {
    const r = normalizar({ ...base, escore_valor: 9 }, { tipo: "ubere" });
    expect(r.escore).toBeNull();
    expect(r.tipo).toBe("ubere");
  });
  it("pasto: nota combinada, aviso do laboratório e situação coerente com a nota", () => {
    const r = normalizar({ ...base, tipo: "pasto", situacao: "bom", indicios: [], nota: 40, escore_valor: null }, { tipo: "pasto", notaRespostas: 50 });
    expect(r.nota).toBe(46);
    expect(r.situacao).toBe("atencao");
    expect(r.aviso).toBe(AVISO_LABORATORIO);
  });
  it("foto ruim: sem indícios e com explicação", () => {
    const r = normalizar({ ...base, fotos_adequadas: false, problema_fotos: "" });
    expect(r.indicios).toEqual([]);
    expect(r.problema_fotos).toMatch(/luz do dia/);
  });
  it("triagem antiga (sem campos novos) continua passando", () => {
    const { tipo, situacao, nota, escore_valor, escore_maximo, escore_rotulo, profissional, sinais_alerta, impacto, ...antiga } = base;
    void [tipo, situacao, nota, escore_valor, escore_maximo, escore_rotulo, profissional, sinais_alerta, impacto];
    const r = normalizar({ ...antiga, indicios: [{ titulo: "Capim baixo", explicacao: "x" }] }, { tipo: "pasto" });
    expect(r.situacao).toBe("atencao");
    expect(r.profissional).toBe("agronomo");
  });
});

describe("texto do chat", () => {
  it("mostra semáforo, escore, o que fazer e quando chamar", () => {
    const t = textoAnaliseChat(normalizar(base));
    expect(t).toContain("🟡 *Atenção* · Vaca (corpo e saúde)");
    expect(t).toContain("Escore corporal (ECC): *2,5 de 5*");
    expect(t).toContain("• *Costelas aparecendo* (moderado)");
    expect(t).toContain("*Faça agora:*\n1. Separe as vacas magras");
    expect(t).toContain("*Chame o veterinário na hora se:*");
  });
  it("foto ruim pede outra com as dicas do tipo", () => {
    const t = textoAnaliseChat(normalizar({ ...base, fotos_adequadas: false, problema_fotos: "Está escura." }));
    expect(t).toContain("Não deu para avaliar");
    expect(t).toContain("Vaca inteira, de lado");
  });
});
