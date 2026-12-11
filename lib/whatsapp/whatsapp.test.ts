import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { assinaturaValida, chaveRemetente, lerMensagens, numeroComNove } from "./meta";
import { aplicarCorrecao, decidirIntencao, textoCusto, textoEntendido } from "./intencao";
import { resumir } from "../calculos";

const hoje = new Date(2026, 11, 11, 6, 0);

describe("assinatura da Meta", () => {
  const corpo = '{"entry":[]}';
  const sig = "sha256=" + createHmac("sha256", "segredo").update(corpo).digest("hex");
  it("aceita a assinatura certa", () => expect(assinaturaValida(corpo, sig, "segredo")).toBe(true));
  it("recusa assinatura errada, ausente ou com corpo mudado", () => {
    expect(assinaturaValida(corpo, sig, "outro")).toBe(false);
    expect(assinaturaValida(corpo, null, "segredo")).toBe(false);
    expect(assinaturaValida(corpo + " ", sig, "segredo")).toBe(false);
    expect(assinaturaValida(corpo, "sha256=abc", "segredo")).toBe(false);
  });
});

describe("leitura do payload", () => {
  const payload = (msg: object, contato: object = { wa_id: "5586999990000", user_id: "BR.123", profile: { name: "José" } }) => ({
    entry: [{ changes: [{ value: { contacts: [contato], messages: [msg] } }] }],
  });
  it("texto", () => {
    const [m] = lerMensagens(payload({ id: "w1", from: "5586999990000", from_user_id: "BR.123", type: "text", text: { body: "oi" } }));
    expect(m).toMatchObject({ id: "w1", tipo: "texto", texto: "oi", nome: "José" });
    expect(chaveRemetente(m.remetente)).toBe("BR.123");
  });
  it("áudio traz o id da mídia", () => {
    const [m] = lerMensagens(payload({ id: "w2", from: "5586999990000", type: "audio", audio: { id: "MID9", mime_type: "audio/ogg; codecs=opus" } }));
    expect(m).toMatchObject({ tipo: "audio", audioId: "MID9" });
    expect(chaveRemetente(m.remetente)).toBe("5586999990000");
  });
  it("botão de resposta", () => {
    const [m] = lerMensagens(payload({ id: "w3", from: "5586999990000", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "sim", title: "Sim, salvar" } } }));
    expect(m).toMatchObject({ tipo: "botao", botaoId: "sim" });
  });
  it("sem número (só BSUID) ainda funciona", () => {
    const [m] = lerMensagens(payload({ id: "w4", from_user_id: "BR.999", type: "text", text: { body: "custo" } }, { user_id: "BR.999" }));
    expect(m.remetente).toEqual({ numero: null, userId: "BR.999" });
  });
  it("ignora status de entrega", () => {
    expect(lerMensagens({ entry: [{ changes: [{ value: { statuses: [{ id: "x", status: "read" }] } }] }] })).toEqual([]);
  });
});

describe("intenção", () => {
  const sem = { temPendente: false, hoje };
  const com = { temPendente: true, hoje };
  it("código de 6 números", () => expect(decidirIntencao("123 456", sem)).toEqual({ tipo: "codigo", codigo: "123456" }));
  it("comandos", () => {
    expect(decidirIntencao("MENU", sem).tipo).toBe("menu");
    expect(decidirIntencao("Técnico", sem).tipo).toBe("pergunta");
    expect(decidirIntencao("sair", sem).tipo).toBe("sair");
    expect(decidirIntencao("CUSTO", sem).tipo).toBe("custo");
  });
  it("pergunta de custo falada", () => {
    expect(decidirIntencao("Quanto tá custando meu litro?", sem).tipo).toBe("custo");
    expect(decidirIntencao("quanto está custando o litro do leite", sem).tipo).toBe("custo");
  });
  it("frase da ordenha vira registro de leite", () => {
    const i = decidirIntencao("Tirei 172 litros hoje", sem);
    expect(i.tipo).toBe("registro");
    if (i.tipo === "registro") expect(i.lancamento).toMatchObject({ tipo: "leite", litros: 172, data: "2026-12-11" });
  });
  it("frase da ração vira gasto", () => {
    const i = decidirIntencao("comprei 10 sacos de ração por 600 reais", sem);
    if (i.tipo !== "registro") throw new Error(i.tipo);
    expect(i.lancamento).toMatchObject({ tipo: "gasto", categoria: "racao", valor: 600, quantidade: 10 });
  });
  it("sim e não só valem com registro pendente", () => {
    expect(decidirIntencao("Sim", com).tipo).toBe("confirmar");
    expect(decidirIntencao("sim, pode salvar", com).tipo).toBe("confirmar");
    expect(decidirIntencao("Não.", com).tipo).toBe("cancelar");
    expect(decidirIntencao("sim", sem).tipo).toBe("pergunta");
  });
  it("correção falada", () => {
    expect(decidirIntencao("não, foram 180 litros", com)).toEqual({ tipo: "corrigir", frase: "foram 180 litros" });
  });
  it("valor solto quando falta o valor", () => {
    expect(decidirIntencao("600 reais", { ...com, faltaValor: true })).toEqual({ tipo: "valor", valor: 600 });
    expect(decidirIntencao("seiscentos", { ...com, faltaValor: true })).toEqual({ tipo: "valor", valor: 600 });
  });
  it("dúvida vai para o assistente", () => {
    expect(decidirIntencao("Como melhorar meu pasto?", sem).tipo).toBe("pergunta");
    expect(decidirIntencao("quanto de ração dou pra vaca de 15 litros", sem).tipo).toBe("pergunta");
  });
});

describe("correção e textos", () => {
  it("troca os litros do registro de leite", () => {
    const i = decidirIntencao("tirei 172 litros hoje", { temPendente: false, hoje });
    if (i.tipo !== "registro") throw new Error();
    expect(aplicarCorrecao(i.lancamento, "foram 180 litros", hoje).litros).toBe(180);
    expect(aplicarCorrecao(i.lancamento, "180", hoje).litros).toBe(180);
  });
  it("mostra o que entendeu", () => {
    const i = decidirIntencao("tirei 172 litros hoje", { temPendente: false, hoje });
    if (i.tipo !== "registro") throw new Error();
    expect(textoEntendido(i.lancamento, "2026-12-11")).toBe("Leite tirado: *172 litros* (hoje)");
  });
  it("custo de novembro do José: R$ 2,68 contra R$ 2,45", () => {
    const r = resumir(
      [
        { tipo: "gasto", categoria: "racao", valor: 8800, litros: null, data: "2026-11-05" },
        { tipo: "gasto", categoria: "outros", valor: 4420, litros: null, data: "2026-11-06" },
        { tipo: "leite", categoria: null, valor: null, litros: 4937, data: "2026-11-30" },
      ],
      2.45,
    );
    const t = textoCusto(r, "novembro", []);
    expect(t).toContain("Custo do litro: *R$ 2,68*");
    expect(t).toContain("Prejuízo: *R$ 0,23 por litro*");
    expect(t).toContain("ração, 67% do total");
  });
});

describe("9 do celular brasileiro", () => {
  it("coloca o 9 no celular que chega com 12 dígitos", () => expect(numeroComNove("559992054598")).toBe("5599992054598"));
  it("não mexe em número que já tem o 9, em fixo nem em outro país", () => {
    expect(numeroComNove("5599992054598")).toBe("5599992054598");
    expect(numeroComNove("558632211234")).toBe("558632211234");
    expect(numeroComNove("14155550123")).toBe("14155550123");
  });
});
