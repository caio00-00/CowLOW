import { describe, expect, it } from "vitest";
import { traduzirErro } from "./erros";

describe("traduzirErro", () => {
  it("rede", () => expect(traduzirErro(new TypeError("Failed to fetch"))).toMatch(/Sem conexão/));
  it("sessão", () => expect(traduzirErro({ message: "JWT expired", code: "PGRST303" })).toMatch(/sessão expirou/));
  it("RLS", () => expect(traduzirErro({ message: 'new row violates row-level security policy for table "visitas"', code: "42501" })).toMatch(/permissão/));
  it("login", () => expect(traduzirErro({ message: "Invalid login credentials" })).toBe("E-mail ou senha não conferem."));
  it("português passa direto", () => expect(traduzirErro(new Error("Envie de 2 a 4 fotos."))).toBe("Envie de 2 a 4 fotos."));
  it("desconhecido vira mensagem com detalhe", () => expect(traduzirErro(new Error("weird thing"))).toMatch(/^Não deu certo.*weird thing/));
  it("vazio", () => expect(traduzirErro(null)).toMatch(/^Não deu certo/));
});
