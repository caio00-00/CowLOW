/**
 * O mesmo roteiro do bot do WhatsApp, pelo Telegram: banco em memória, Telegram e Gemini simulados.
 * Conectar pelo link /start <código> → áudio → toque no botão Sim → custo → SAIR.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Linha = Record<string, unknown>;
const tabelas: Record<string, Linha[]> = {};
const enviados: string[] = [];

/** Fake mínimo do cliente Supabase (só o que o bot usa). */
function fakeDb() {
  return {
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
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
const fechados: string[] = [];
vi.mock("./api", async (orig) => ({
  ...(await orig<typeof import("./api")>()),
  enviarTexto: async (_p: unknown, t: string) => void enviados.push(t),
  enviarBotoes: async (_p: unknown, t: string, b: { titulo: string }[]) => void enviados.push(`${t} [${b.map((x) => x.titulo).join("|")}]`),
  baixarMidia: async () => ({ mime: "audio/ogg", base64: "" }),
  digitando: async () => undefined,
  fecharBotoes: async (_p: unknown, id: string) => void fechados.push(id),
}));

const { processarTelegram } = await import("./bot");
const { lerMensagem } = await import("./api");

let n = 0;
const chat = { id: 777, type: "private" };
const msg = (m: object) => lerMensagem({ update_id: ++n, message: { message_id: n, chat, from: { first_name: "José" }, ...m } })!;
const texto = (text: string) => msg({ text });
const botao = (data: string) => lerMensagem({ update_id: ++n, callback_query: { id: `q${n}`, data, message: { message_id: 1, chat } } })!;
const ultima = () => enviados[enviados.length - 1];

beforeEach(() => {
  for (const k of Object.keys(tabelas)) delete tabelas[k];
  enviados.length = 0;
  fechados.length = 0;
  process.env.GEMINI_API_KEY = "x";
  tabelas.usuarios = [{ id: "u1", nome: "José da Silva", whatsapp_id: null, telegram_id: null }];
  tabelas.propriedades = [{ id: "p1", produtor_id: "u1", preco_leite_referencia: "2.45", criado_em: "2026-01-01" }];
  tabelas.whatsapp_codigos = [{ codigo: "123456", usuario_id: "u1", expira_em: new Date(Date.now() + 600_000).toISOString() }];
  tabelas.lancamentos = [];
  tabelas.visitas = [];
});

describe("roteiro da demo no Telegram", () => {
  it("sem vínculo pede o código; o link /start <código> conecta", async () => {
    await processarTelegram(texto("/start"));
    expect(ultima()).toContain("Conectar Telegram");
    await processarTelegram(texto("/start 123456"));
    expect(ultima()).toContain("Telegram conectado");
    expect(tabelas.usuarios[0].telegram_id).toBe("777");
    expect(tabelas.usuarios[0].whatsapp_id).toBeNull();
  });

  it("áudio → Ouvi + botões → toque em Sim salva com origem telegram → /custo", async () => {
    tabelas.usuarios[0].telegram_id = "777";
    await processarTelegram(msg({ voice: { file_id: "F1", mime_type: "audio/ogg" } }));
    expect(ultima()).toMatch(/^Ouvi: "Tirei 172 litros hoje"/);
    expect(ultima()).toContain("[Sim, salvar|Não]");
    await processarTelegram(texto("não, foram 180 litros"));
    expect(ultima()).toContain("*180 litros*");
    await processarTelegram(botao("sim"));
    expect(fechados).toHaveLength(1);
    expect(ultima()).toContain("Salvo");
    expect(tabelas.lancamentos[0]).toMatchObject({ tipo: "leite", litros: 180, origem: "telegram" });
    await processarTelegram(texto("/custo"));
    expect(ultima()).toContain("Custo do litro");
  });

  it("não abre pedido de técnico; pergunta vai ao assistente; /sair desconecta", async () => {
    tabelas.usuarios[0].telegram_id = "777";
    await processarTelegram(texto("/tecnico"));
    expect(tabelas.visitas).toHaveLength(0);
    await processarTelegram(texto("Como melhorar meu pasto?"));
    expect(ultima()).toBe("Resposta do assistente.");
    await processarTelegram(texto("/sair"));
    expect(tabelas.usuarios[0].telegram_id).toBeNull();
  });

  it("foto com legenda → semáforo, o que fazer e o aviso de chamar o veterinário (só texto), fica no histórico", async () => {
    process.env.MODO_DEMO = "1";
    process.env.NEXT_PUBLIC_ANALISE_FOTO = "1";
    tabelas.usuarios[0].telegram_id = "777";
    await processarTelegram(msg({ photo: [{ file_id: "P0" }, { file_id: "P1" }], caption: "o teto da Mimosa está inchado" }));
    expect(enviados[0]).toContain("Recebi a foto");
    expect(enviados[1]).toContain("🔴 *Problema* · Úbere e tetos");
    expect(enviados[1]).toContain("*Faça agora:*");
    expect(enviados[1]).toContain("*Chame o veterinário na hora se:*");
    expect(enviados[1]).toContain("🩺 *Chame um veterinário");
    expect(enviados).toHaveLength(2);
    expect(tabelas.analises_foto[0]).toMatchObject({ tipo: "ubere", origem: "telegram", descricao: "o teto da Mimosa está inchado" });
    expect((tabelas.analises_foto[0].foto_urls as string[])[0]).toMatch(/^u1\/analises\/.+-telegram\.jpg$/);
    delete process.env.MODO_DEMO;
    delete process.env.NEXT_PUBLIC_ANALISE_FOTO;
  });

  it("com a análise por foto desligada, a foto não é analisada", async () => {
    tabelas.usuarios[0].telegram_id = "777";
    await processarTelegram(msg({ photo: [{ file_id: "P0" }] }));
    expect(ultima()).toContain("não analiso fotos");
    expect(tabelas.analises_foto ?? []).toHaveLength(0);
  });

  it("foto sem conta conectada pede o código", async () => {
    await processarTelegram(msg({ photo: [{ file_id: "P0" }] }));
    expect(ultima()).toContain("Conectar Telegram");
  });

  it("aviso repetido pelo Telegram é ignorado", async () => {
    tabelas.usuarios[0].telegram_id = "777";
    const m = texto("tirei 50 litros");
    await processarTelegram(m);
    await processarTelegram(m);
    expect(enviados).toHaveLength(1);
  });
});
