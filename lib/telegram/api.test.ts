import { describe, expect, it } from "vitest";
import { lerMensagem, paraHtml, segredoValido, traduzirComando } from "./api";

const privado = { id: 777, type: "private" };

describe("Telegram: comandos", () => {
  it("/start com código vira o código (link t.me/bot?start=123456)", () => {
    expect(traduzirComando("/start 123456")).toBe("123456");
  });
  it("/start sozinho e /ajuda viram menu", () => {
    expect(traduzirComando("/start")).toBe("menu");
    expect(traduzirComando("/ajuda")).toBe("menu");
  });
  it("/custo@Bot vira custo; texto normal passa igual", () => {
    expect(traduzirComando("/custo@CowLowBot")).toBe("custo");
    expect(traduzirComando("  tirei 170 litros ")).toBe("tirei 170 litros");
  });
});

describe("Telegram: lerMensagem", () => {
  it("texto em conversa privada, com o chat como remetente", () => {
    expect(lerMensagem({ update_id: 10, message: { chat: privado, from: { first_name: "Zé" }, text: "tirei 170 litros" } }))
      .toMatchObject({ id: "10", remetente: { numero: null, userId: "777" }, nome: "Zé", tipo: "texto", texto: "tirei 170 litros" });
  });
  it("nota de voz traz o file_id", () => {
    expect(lerMensagem({ update_id: 11, message: { chat: privado, voice: { file_id: "abc" } } })).toMatchObject({ tipo: "audio", audioId: "abc" });
  });
  it("toque no botão vira botao, com o id do toque", () => {
    expect(lerMensagem({ update_id: 12, callback_query: { id: "q1", data: "nao", message: { message_id: 5, chat: privado } } }))
      .toMatchObject({ tipo: "botao", botaoId: "nao", callbackId: "q1", mensagemBotoes: 5 });
  });
  it("foto vira imagem; grupos e avisos estranhos são ignorados", () => {
    expect(lerMensagem({ update_id: 14, message: { chat: privado, photo: [{}] } })?.tipo).toBe("imagem");
    expect(lerMensagem({ update_id: 16, message: { chat: privado, photo: [{ file_id: "pq" }, { file_id: "grande" }], caption: "olha o carrapato" } }))
      .toMatchObject({ tipo: "imagem", midiaId: "grande", legenda: "olha o carrapato" });
    expect(lerMensagem({ update_id: 17, message: { chat: privado, document: { file_id: "doc", mime_type: "image/jpeg" } } }))
      .toMatchObject({ tipo: "imagem", midiaId: "doc" });
    expect(lerMensagem({ update_id: 15, message: { chat: { id: -1, type: "group" }, text: "oi" } })).toBeNull();
    expect(lerMensagem({ foo: 1 })).toBeNull();
  });
});

describe("Telegram: formatação e segredo", () => {
  it("*negrito* vira <b> e < > & são escapados", () => {
    expect(paraHtml("Mande *CUSTO* <já> & pronto")).toBe("Mande <b>CUSTO</b> &lt;já&gt; &amp; pronto");
  });
  it("confere o secret_token", () => {
    expect(segredoValido("abc_123", "abc_123")).toBe(true);
    expect(segredoValido("abc_124", "abc_123")).toBe(false);
    expect(segredoValido(null, "abc_123")).toBe(false);
    expect(segredoValido("x", undefined)).toBe(false);
  });
});
