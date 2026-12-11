/**
 * Conversa completa com o bot, com banco em memória e Meta/Gemini simulados.
 * Roteiro da demo: conectar com código → áudio "tirei 172 litros" → "sim" falado → custo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Linha = Record<string, unknown>;
const tabelas: Record<string, Linha[]> = {};
const enviados: string[] = [];

/** Fake mínimo do cliente Supabase (só o que o bot usa). */
function fakeDb() {
  return {
    from(t: string) {
      tabelas[t] ??= [];
      const filtros: ((l: Linha) => boolean)[] = [];
      let acao: "select" | "update" | "delete" = "select";
      let novos: Linha = {};
      let ordem: { col: string; asc: boolean } | null = null;
      let head = false;
      const linhas = () => {
        let r = tabelas[t].filter((l) => filtros.every((f) => f(l)));
        if (ordem) r = [...r].sort((a, b) => (String(a[ordem!.col]) < String(b[ordem!.col]) ? -1 : 1) * (ordem!.asc ? 1 : -1));
        return r;
      };
      const executar = () => {
        if (acao === "update") {
          for (const l of linhas()) {
            if (t === "usuarios" && novos.whatsapp_id && tabelas[t].some((o) => o !== l && o.whatsapp_id === novos.whatsapp_id))
              return { data: null, error: { code: "23505", message: "dup" } };
            Object.assign(l, novos);
          }
          return { data: null, error: null };
        }
        if (acao === "delete") {
          const fora = new Set(linhas());
          tabelas[t] = tabelas[t].filter((l) => !fora.has(l));
          return { data: null, error: null };
        }
        const r = linhas();
        return head ? { data: null, count: r.length, error: null } : { data: r, error: null };
      };
      const q = {
        select: (_c?: string, o?: { head?: boolean }) => ((head = Boolean(o?.head)), q),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), q),
        in: (c: string, v: unknown[]) => (filtros.push((l) => v.includes(l[c])), q),
        gt: (c: string, v: string) => (filtros.push((l) => String(l[c]) > v), q),
        gte: (c: string, v: string) => (filtros.push((l) => String(l[c]) >= v), q),
        lt: (c: string, v: string) => (filtros.push((l) => String(l[c]) < v), q),
        order: (col: string, o?: { ascending?: boolean }) => ((ordem = { col, asc: o?.ascending !== false }), q),
        limit: () => q,
        maybeSingle: async () => ({ data: linhas()[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(executar()).then(ok),
        insert: async (l: Linha) => {
          if (t === "whatsapp_eventos" && tabelas[t].some((o) => o.id === l.id)) return { error: { code: "23505", message: "dup" } };
          tabelas[t].push({ criado_em: new Date().toISOString(), ...l });
          return { error: null };
        },
        upsert: async (l: Linha) => {
          tabelas[t] = tabelas[t].filter((o) => o.usuario_id !== l.usuario_id);
          tabelas[t].push(l);
          return { error: null };
        },
        update: (v: Linha) => ((acao = "update"), (novos = v), q),
        delete: () => ((acao = "delete"), q),
      };
      return q;
    },
  };
}

vi.mock("../servidor", () => ({ dbAdmin: () => fakeDb() }));
vi.mock("../gemini", () => ({ transcreverAudio: async () => "Tirei 172 litros hoje" }));
vi.mock("../assistente", () => ({ responderAssistente: async () => ({ conversa_id: "c1", resposta: "Resposta do assistente.", sugerir_tecnico: false }) }));
vi.mock("./meta", async (orig) => ({
  ...(await orig<typeof import("./meta")>()),
  enviarTexto: async (_p: unknown, t: string) => void enviados.push(t),
  enviarBotoes: async (_p: unknown, t: string, b: { titulo: string }[]) => void enviados.push(`${t} [${b.map((x) => x.titulo).join("|")}]`),
  baixarMidia: async () => ({ mime: "audio/ogg", base64: "" }),
}));

const { processarMensagem } = await import("./bot");
const { lerMensagens } = await import("./meta");

let n = 0;
const de = { from: "5586999990000", from_user_id: "BR.1" };
const msg = (m: object) => lerMensagens({ entry: [{ changes: [{ value: { contacts: [{ wa_id: de.from, user_id: de.from_user_id }], messages: [{ id: `w${++n}`, ...de, ...m }] } }] }] })[0];
const texto = (body: string) => msg({ type: "text", text: { body } });
const ultima = () => enviados[enviados.length - 1];

beforeEach(() => {
  for (const k of Object.keys(tabelas)) delete tabelas[k];
  enviados.length = 0;
  process.env.GEMINI_API_KEY = "x";
  tabelas.usuarios = [{ id: "u1", nome: "José da Silva", whatsapp_id: null }];
  tabelas.propriedades = [{ id: "p1", produtor_id: "u1", preco_leite_referencia: "2.45", criado_em: "2026-01-01" }];
  tabelas.whatsapp_codigos = [{ codigo: "123456", usuario_id: "u1", expira_em: new Date(Date.now() + 600_000).toISOString() }];
  tabelas.lancamentos = [];
  tabelas.visitas = [];
});

describe("roteiro da demo no WhatsApp", () => {
  it("sem vínculo pede o código; código errado recusa; código certo conecta", async () => {
    await processarMensagem(texto("oi"));
    expect(ultima()).toContain("Conectar WhatsApp");
    await processarMensagem(texto("000000"));
    expect(ultima()).toContain("não vale");
    await processarMensagem(texto("123456"));
    expect(ultima()).toContain("número conectado");
    expect(tabelas.usuarios[0].whatsapp_id).toBe("BR.1");
    expect(tabelas.whatsapp_codigos).toHaveLength(0);
  });

  it("áudio → Ouvi + botões → sim falado salva → custo", async () => {
    tabelas.usuarios[0].whatsapp_id = "BR.1";
    await processarMensagem(msg({ type: "audio", audio: { id: "MID" } }));
    expect(ultima()).toMatch(/^Ouvi: "Tirei 172 litros hoje"/);
    expect(ultima()).toContain("Leite tirado: *172 litros*");
    expect(ultima()).toContain("[Sim, salvar|Não]");
    expect(tabelas.lancamentos).toHaveLength(0);

    await processarMensagem(texto("não, foram 180 litros"));
    expect(ultima()).toContain("*180 litros*");

    await processarMensagem(msg({ type: "interactive", interactive: { button_reply: { id: "sim", title: "Sim, salvar" } } }));
    expect(ultima()).toContain("Salvo");
    expect(tabelas.lancamentos).toHaveLength(1);
    expect(tabelas.lancamentos[0]).toMatchObject({ tipo: "leite", litros: 180, origem: "whatsapp", propriedade_id: "p1" });

    await processarMensagem(texto("Quanto tá custando meu litro?"));
    expect(ultima()).toContain("Custo do litro");
  });

  it("gasto sem valor pergunta o valor e depois confirma", async () => {
    tabelas.usuarios[0].whatsapp_id = "BR.1";
    await processarMensagem(texto("comprei 10 sacos de ração"));
    expect(ultima()).toContain("Quanto foi");
    await processarMensagem(texto("600 reais"));
    expect(ultima()).toContain("R$ 600,00");
    await processarMensagem(texto("sim"));
    expect(tabelas.lancamentos[0]).toMatchObject({ tipo: "gasto", categoria: "racao", valor: 600, quantidade: 10 });
  });

  it("mensagem repetida pela Meta é ignorada", async () => {
    tabelas.usuarios[0].whatsapp_id = "BR.1";
    const m = texto("tirei 50 litros");
    await processarMensagem(m);
    await processarMensagem(m);
    expect(enviados).toHaveLength(1);
  });

  it("técnico abre um pedido só uma vez; pergunta vai ao assistente; SAIR desconecta", async () => {
    tabelas.usuarios[0].whatsapp_id = "BR.1";
    await processarMensagem(texto("técnico"));
    expect(tabelas.visitas).toHaveLength(1);
    await processarMensagem(texto("técnico"));
    expect(tabelas.visitas).toHaveLength(1);
    expect(ultima()).toContain("já tem um pedido");
    await processarMensagem(texto("Como melhorar meu pasto?"));
    expect(ultima()).toBe("Resposta do assistente.");
    await processarMensagem(texto("sair"));
    expect(tabelas.usuarios[0].whatsapp_id).toBeNull();
  });
});

describe("envio para a Meta", () => {
  it("manda com o 9 e, se der 131030, tenta sem o 9", async () => {
    const real = await vi.importActual<typeof import("./meta")>("./meta");
    process.env.WHATSAPP_TOKEN = "t";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "1";
    const para: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (_u: string, init: { body: string }) => {
      const to = JSON.parse(init.body).to as string;
      para.push(to);
      return to === "5599992054598"
        ? new Response('{"error":{"code":131030}}', { status: 400 })
        : new Response("{}", { status: 200 });
    }) as unknown as typeof fetch;
    try {
      await real.enviarTexto({ numero: "559992054598", userId: null }, "oi");
      expect(para).toEqual(["5599992054598", "559992054598"]);
    } finally {
      globalThis.fetch = orig;
    }
  });
});
