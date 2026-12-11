import "server-only";
/**
 * Lógica do bot do LacZap, usada pelo WhatsApp (app/api/whatsapp) e pelo Telegram (app/api/telegram),
 * chamada depois de responder 200 ao webhook.
 * Sem login no chat: usa a service role e SEMPRE filtra pelo usuário ligado ao número/conta.
 * O que muda de um canal para outro (envio, áudio, coluna do vínculo, textos) fica em `CanalBot`.
 */
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dbAdmin } from "../servidor";
import { transcreverAudio } from "../gemini";
import { responderAssistente } from "../assistente";
import { analisarFotos, iaDisponivel, type Imagem } from "../analise-ia";
import { textoAnaliseChat } from "../analise";
import { resumir, semanas } from "../calculos";
import type { LancamentoInterpretado } from "../interpretar";
import type { Lancamento, ResultadoTriagem } from "../tipos";
import { baixarMidia, chaveRemetente, enviarBotoes, enviarTexto, mascarar, type MensagemRecebida, type Remetente } from "./meta";
import { aplicarCorrecao, decidirIntencao, recalcularFaltando, textoCusto, textoEntendido, textoMenu } from "./intencao";
import { analiseFotoAtiva } from "../recursos";

const LIMITE_PERGUNTAS_DIA = 30;
const LIMITE_CODIGOS_ERRADOS_HORA = 5;
const BOTOES_CONFIRMAR = [
  { id: "sim", titulo: "Sim, salvar" },
  { id: "nao", titulo: "Não" },
];
const BOTOES_MENU = [{ id: "custo", titulo: "Ver custo" }];

/** Agora no horário de Brasília/Teresina (UTC-3), como Date "local" — o servidor da Vercel roda em UTC. */
export function agoraBrasil(base = new Date()): Date {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(base)
      .map((x) => [x.type, x.value]),
  );
  return new Date(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
}
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** O que o núcleo do bot precisa de cada canal de chat. */
export interface CanalBot {
  nome: "whatsapp" | "telegram";
  /** para o produtor ler: "WhatsApp", "Telegram" */
  rotulo: string;
  /** como o produtor chama o que conectou: "número", "Telegram" */
  oQue: string;
  /** coluna de `usuarios` com o id do chat vinculado */
  coluna: "whatsapp_id" | "telegram_id";
  colunaData: "whatsapp_vinculado_em" | "telegram_vinculado_em";
  /** prefixo nos ids gravados em whatsapp_eventos/whatsapp_uso, para os canais não colidirem */
  prefixo: string;
  enviarTexto(para: Remetente, texto: string): Promise<unknown>;
  enviarBotoes(para: Remetente, texto: string, botoes: { id: string; titulo: string }[]): Promise<unknown>;
  baixarMidia(id: string): Promise<{ mime: string; base64: string }>;
  /** opcional: mostra "digitando..." enquanto o áudio é ouvido ou a IA pensa */
  digitando?(para: Remetente): Promise<unknown>;
}

export const CANAL_WHATSAPP: CanalBot = {
  nome: "whatsapp",
  rotulo: "WhatsApp",
  oQue: "número",
  coluna: "whatsapp_id",
  colunaData: "whatsapp_vinculado_em",
  prefixo: "",
  enviarTexto: (p, t) => enviarTexto(p, t),
  enviarBotoes: (p, t, b) => enviarBotoes(p, t, b),
  baixarMidia: (id) => baixarMidia(id),
};

interface Contexto {
  db: SupabaseClient;
  canal: CanalBot;
  para: Remetente;
  /** "Ouvi: ..." quando veio de áudio, para o produtor conferir a transcrição */
  prefixo: string;
}

const responder = (c: Contexto, texto: string) => c.canal.enviarTexto(c.para, c.prefixo + texto);
const responderComBotoes = (c: Contexto, texto: string, botoes: { id: string; titulo: string }[]) => c.canal.enviarBotoes(c.para, c.prefixo + texto, botoes);
const log = (c: Contexto) => `[${c.canal.nome}]`;
/** "conecte este número" / "conecte este Telegram" */
const pedirConexao = (c: Contexto) =>
  `conecte este ${c.canal.oQue} no app: em *Propriedade e conta*, toque em *Conectar ${c.canal.rotulo}* e mande aqui o código de 6 números.`;

async function contarUso(db: SupabaseClient, remetente: string, tipo: "codigo_errado" | "pergunta", desdeMs: number) {
  const { count } = await db.from("whatsapp_uso").select("id", { count: "exact", head: true })
    .eq("remetente", remetente).eq("tipo", tipo).gte("em", new Date(Date.now() - desdeMs).toISOString());
  return count ?? 0;
}

/** Mensagem do WhatsApp (a rota /api/whatsapp chama esta). */
export const processarMensagem = (m: MensagemRecebida) => processarMensagemCanal(m, CANAL_WHATSAPP);

export async function processarMensagemCanal(m: MensagemRecebida, canal: CanalBot): Promise<void> {
  const c: Contexto = { db: null as unknown as SupabaseClient, canal, para: m.remetente, prefixo: "" };
  try {
    c.db = dbAdmin();
    // O canal pode reenviar a mesma mensagem: grava o id e para se já existia
    const { error: repetida } = await c.db.from("whatsapp_eventos").insert({ id: canal.prefixo + m.id });
    if (repetida) {
      if (repetida.code === "23505") console.log(`${log(c)} mensagem ${m.id.slice(-8)} repetida, ignorada`);
      // tabela faltando ou outro erro do banco: avisa no log e segue (melhor responder do que ficar mudo)
      else console.error(`${log(c)} não gravei o id da mensagem (${repetida.code}): ${repetida.message}. Rodou supabase/whatsapp.sql?`);
      if (repetida.code === "23505") return;
    }
    await tratar(c, m);
  } catch (e) {
    console.error(`${log(c)} Bot falhou`, e);
    await canal.enviarTexto(m.remetente, "Tive um problema aqui e não consegui responder. Tente de novo em instantes.").catch((e2) => console.error(`${log(c)} nem o aviso de erro foi enviado`, e2));
  }
}

async function tratar(c: Contexto, m: MensagemRecebida) {
  const { db, canal } = c;
  const chave = chaveRemetente(m.remetente);
  /** chave nos limites (whatsapp_uso), separada por canal */
  const chaveUso = canal.prefixo + chave;

  // ---------- quem é ----------
  let { data: usuario } = await db.from("usuarios").select("id,nome").eq(canal.coluna, chave).maybeSingle();
  if (!usuario && m.remetente.numero && m.remetente.numero !== chave)
    ({ data: usuario } = await db.from("usuarios").select("id,nome").eq(canal.coluna, m.remetente.numero).maybeSingle());

  console.log(`${log(c)} ${m.tipo} de ${mascarar(m.remetente.numero ?? chave)}: ${usuario ? "conta conectada" : "sem conta"}`);

  // ---------- o que disse ----------
  let texto = m.texto ?? "";
  if (m.tipo === "imagem") {
    if (!usuario) return responder(c, `Olá! Para usar o LacZap, ${pedirConexao(c)}`);
    // análise por foto desligada por enquanto (lib/recursos.ts)
    if (!analiseFotoAtiva()) return responder(c, "Por enquanto eu não analiso fotos. Mande áudio ou texto, ou MENU para ver o que posso fazer.");
    return analisarFotoDoChat(c, m, usuario.id, chaveUso);
  }
  if (m.tipo === "outro")
    return responder(c, `Por enquanto eu entendo texto${analiseFotoAtiva() ? ", áudio e foto" : " e áudio"}. Mande MENU para ver o que posso fazer.`);
  if (m.tipo === "audio") {
    if (!usuario) return responder(c, `Olá! Para usar o LacZap, ${pedirConexao(c)}`);
    if (!process.env.GEMINI_API_KEY || !m.audioId) return responder(c, "Ainda não consigo ouvir áudio. Escreva, por exemplo: tirei 172 litros hoje.");
    await canal.digitando?.(m.remetente).catch(() => undefined);
    try {
      texto = await transcreverAudio(await canal.baixarMidia(m.audioId));
    } catch (e) {
      console.error("Transcrição falhou", e);
      return responder(c, "Não consegui ouvir esse áudio. Pode mandar de novo, ou escrever?");
    }
    if (!texto) return responder(c, "Não ouvi nenhuma fala nesse áudio. Pode mandar de novo?");
    c.prefixo = `Ouvi: "${texto}"\n\n`;
  }
  if (m.tipo === "botao" && m.botaoId) texto = { sim: "sim", nao: "não", custo: "custo", menu: "menu" }[m.botaoId] ?? texto;
  texto = texto.slice(0, 1000);

  const agora = agoraBrasil();
  const hoje = isoLocal(agora);

  // ---------- número ainda não conectado ----------
  if (!usuario) {
    const intencao = decidirIntencao(texto, { temPendente: false, hoje: agora });
    if (intencao.tipo !== "codigo")
      return responder(c, `Olá! Eu sou o LacZap. Para começar, abra o app, vá em *Propriedade e conta*, toque em *Conectar ${canal.rotulo}* e mande aqui o código de 6 números.`);
    if ((await contarUso(db, chaveUso, "codigo_errado", 3600_000)) >= LIMITE_CODIGOS_ERRADOS_HORA)
      return responder(c, "Muitos códigos errados. Espere uma hora e gere um código novo no app.");
    const { data: cod } = await db.from("whatsapp_codigos").select("usuario_id").eq("codigo", intencao.codigo).gt("expira_em", new Date().toISOString()).maybeSingle();
    if (!cod) {
      await db.from("whatsapp_uso").insert({ remetente: chaveUso, tipo: "codigo_errado" });
      return responder(c, "Esse código não vale ou já venceu (ele dura 15 minutos). Gere outro no app e mande de novo.");
    }
    const { error } = await db.from("usuarios").update({ [canal.coluna]: chave, [canal.colunaData]: new Date().toISOString() }).eq("id", cod.usuario_id);
    if (error) {
      console.error(`Vincular ${canal.rotulo}`, error.message);
      return responder(c, error.code === "23505" ? `Este ${canal.oQue} já está conectado a outra conta. Mande SAIR por ela antes.` : "Não consegui conectar agora. Tente de novo.");
    }
    await db.from("whatsapp_codigos").delete().eq("usuario_id", cod.usuario_id);
    return responderComBotoes(c, `Pronto, ${canal.oQue} conectado! ${textoMenu()}`, BOTOES_MENU);
  }

  // ---------- número conectado ----------
  const { data: prop } = await db.from("propriedades").select("id,preco_leite_referencia").eq("produtor_id", usuario.id).order("criado_em").limit(1).maybeSingle();
  const { data: pend } = await db.from("whatsapp_pendentes").select("lancamento").eq("usuario_id", usuario.id).maybeSingle();
  const pendente = (pend?.lancamento ?? null) as LancamentoInterpretado | null;
  const intencao = decidirIntencao(texto, { temPendente: Boolean(pendente), faltaValor: pendente?.faltando.includes("valor"), hoje: agora });
  console.log(`${log(c)} intenção: ${intencao.tipo}${prop ? "" : " (sem propriedade)"}`);

  const semPropriedade = () => responder(c, "Antes, cadastre sua propriedade no app (leva 1 minuto). Depois é só mandar os áudios aqui.");

  const mostrarPendente = async (l: LancamentoInterpretado) => {
    await db.from("whatsapp_pendentes").upsert({ usuario_id: usuario.id, lancamento: l, criado_em: new Date().toISOString() });
    if (l.faltando.includes("valor"))
      return responder(c, `${textoEntendido(l, hoje)}\n\nQuanto foi, em reais? Pode falar só o valor, por exemplo "600 reais".`);
    return responderComBotoes(c, `Entendi assim:\n${textoEntendido(l, hoje)}\n\nPosso salvar? Responda com o botão ou fale "sim".`, BOTOES_CONFIRMAR);
  };

  switch (intencao.tipo) {
    case "codigo":
      return responder(c, `Este ${canal.oQue} já está conectado. Para trocar de conta, mande SAIR e depois o código novo.`);
    case "menu":
      return responderComBotoes(c, `Olá${usuario.nome ? `, ${usuario.nome.split(" ")[0]}` : ""}! ${textoMenu()}`, BOTOES_MENU);
    case "sair":
      await db.from("whatsapp_pendentes").delete().eq("usuario_id", usuario.id);
      await db.from("usuarios").update({ [canal.coluna]: null, [canal.colunaData]: null }).eq("id", usuario.id);
      return responder(c, `${canal.oQue === "número" ? "Número" : canal.rotulo} desconectado. Seus dados continuam no app. Para voltar, gere um código novo em Propriedade e conta.`);
    case "custo": {
      if (!prop) return semPropriedade();
      const inicioMes = `${hoje.slice(0, 7)}-01`;
      const oito = new Date(agora);
      oito.setDate(oito.getDate() - 56);
      const desde = isoLocal(oito) < inicioMes ? isoLocal(oito) : inicioMes;
      const { data } = await db.from("lancamentos").select("tipo,categoria,valor,litros,data").eq("propriedade_id", prop.id).gte("data", desde);
      const ls = (data ?? []).map((l) => ({ ...l, valor: l.valor === null ? null : Number(l.valor), litros: l.litros === null ? null : Number(l.litros) })) as Lancamento[];
      const ref = prop.preco_leite_referencia ? Number(prop.preco_leite_referencia) : null;
      let mes = ls.filter((l) => l.data >= inicioMes);
      let nomeMes = MESES[agora.getMonth()];
      // começo de mês sem leite ainda: mostra o mês anterior
      if (!mes.some((l) => l.tipo === "leite") && agora.getDate() <= 7) {
        const ant = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);
        const iniAnt = isoLocal(ant);
        mes = ls.filter((l) => l.data >= iniAnt && l.data < inicioMes);
        nomeMes = MESES[ant.getMonth()];
      }
      return responderComBotoes(c, textoCusto(resumir(mes, ref), nomeMes, semanas(ls, ref, hoje).slice(0, 4)), [{ id: "menu", titulo: "Menu" }]);
    }
    case "confirmar": {
      if (!pendente || !prop) return prop ? responder(c, "Não tenho nenhum registro esperando confirmação.") : semPropriedade();
      if (pendente.faltando.length) return mostrarPendente(pendente);
      const { error } = await db.from("lancamentos").insert({
        propriedade_id: prop.id,
        tipo: pendente.tipo,
        categoria: pendente.tipo === "gasto" ? pendente.categoria : null,
        valor: pendente.valor,
        litros: pendente.litros,
        quantidade: pendente.quantidade,
        unidade: pendente.unidade,
        data: pendente.data,
        origem: canal.nome,
        texto_original: (pendente as LancamentoInterpretado & { texto?: string }).texto ?? null,
        sync_id: randomUUID(),
      });
      if (error) throw error;
      await db.from("whatsapp_pendentes").delete().eq("usuario_id", usuario.id);
      return responderComBotoes(c, "Salvo! Já aparece no app.", [{ id: "custo", titulo: "Ver custo" }]);
    }
    case "cancelar":
      await db.from("whatsapp_pendentes").delete().eq("usuario_id", usuario.id);
      return responder(c, "Certo, não salvei. Pode mandar de novo do jeito certo.");
    case "corrigir":
      if (!pendente) return responder(c, "Não tenho nenhum registro esperando confirmação.");
      return mostrarPendente({ ...aplicarCorrecao(pendente, intencao.frase, agora), texto: (pendente as { texto?: string }).texto } as LancamentoInterpretado);
    case "valor":
      if (!pendente) return responder(c, "Não tenho nenhum registro esperando valor.");
      return mostrarPendente(recalcularFaltando({ ...pendente, valor: intencao.valor }));
    case "registro":
      if (!prop) return semPropriedade();
      return mostrarPendente({ ...intencao.lancamento, texto } as LancamentoInterpretado);
    case "pergunta": {
      if ((await contarUso(db, chaveUso, "pergunta", 86_400_000)) >= LIMITE_PERGUNTAS_DIA)
        return responder(c, "Hoje você já fez muitas perguntas. Amanhã eu respondo mais. Para registrar leite e gastos, pode continuar mandando.");
      await db.from("whatsapp_uso").insert({ remetente: chaveUso, tipo: "pergunta" });
      await canal.digitando?.(m.remetente).catch(() => undefined);
      const { data: ultima } = await db.from("conversas").select("id").eq("usuario_id", usuario.id).order("atualizado_em", { ascending: false }).limit(1).maybeSingle();
      const r = await responderAssistente({ db, usuarioId: usuario.id, nome: usuario.nome, mensagem: intencao.texto, conversa_id: ultima?.id ?? null, canal: canal.nome });
      return responder(c, r.resposta);
    }
  }
}

/**
 * Foto recebida no chat: a IA descobre o que é (vaca, úbere, ferida, carrapato, cocho, silagem, fezes, pasto)
 * e responde com o semáforo, o que viu e o que fazer. O texto junto da foto vira contexto.
 * A análise fica no histórico do app (Analisar foto), com a foto.
 */
async function analisarFotoDoChat(c: Contexto, m: MensagemRecebida, usuarioId: string, chaveUso: string) {
  const { db, canal } = c;
  if (!m.midiaId) return responder(c, "Não consegui abrir essa foto. Pode mandar de novo?");
  if (!iaDisponivel()) return responder(c, "Ainda não consigo analisar fotos por aqui. Use *Analisar foto* no app.");
  if ((await contarUso(db, chaveUso, "pergunta", 86_400_000)) >= LIMITE_PERGUNTAS_DIA)
    return responder(c, "Hoje você já mandou muitas fotos e perguntas. Amanhã eu analiso mais. Para registrar leite e gastos, pode continuar mandando.");
  await db.from("whatsapp_uso").insert({ remetente: chaveUso, tipo: "pergunta" });

  await responder(c, "📷 Recebi a foto. Estou olhando, leva uns segundos...");
  await canal.digitando?.(m.remetente).catch(() => undefined);

  let imagem: Imagem;
  try {
    imagem = await canal.baixarMidia(m.midiaId);
  } catch (e) {
    console.error(`${log(c)} não baixei a foto`, e);
    return responder(c, "Não consegui baixar essa foto. Pode mandar de novo?");
  }
  if (!imagem.mime.startsWith("image/")) imagem = { ...imagem, mime: "image/jpeg" };

  const { data: prop } = await db.from("propriedades").select("id,municipio").eq("produtor_id", usuarioId).order("criado_em").limit(1).maybeSingle();
  const legenda = m.legenda?.trim().slice(0, 500) || null;
  let r: ResultadoTriagem;
  try {
    r = await analisarFotos({ imagens: [imagem], tipo: "auto", descricao: legenda, contexto: prop?.municipio ? `Município: ${prop.municipio}.` : "" });
  } catch (e) {
    console.error(`${log(c)} análise da foto falhou`, e);
    return responder(c, "Não consegui analisar a foto agora. Tente de novo em 1 minuto ou use *Analisar foto* no app.");
  }
  console.log(`${log(c)} foto analisada: ${r.tipo} / ${r.situacao}`);
  if (prop && r.fotos_adequadas) await salvarAnalise(db, usuarioId, prop.id, imagem, legenda, r, canal.nome);

  return responder(c, textoAnaliseChat(r));
}

/** Guarda a foto no bucket e a análise no histórico. Se a tabela ainda não existe, só avisa no log. */
async function salvarAnalise(db: SupabaseClient, usuarioId: string, propriedadeId: string, imagem: Imagem, descricao: string | null, r: ResultadoTriagem, origem: CanalBot["nome"]) {
  try {
    const ext = imagem.mime === "image/png" ? "png" : imagem.mime === "image/webp" ? "webp" : "jpg";
    const caminho = `${usuarioId}/analises/${Date.now()}-${origem}.${ext}`;
    const { error: e1 } = await db.storage.from("fotos").upload(caminho, Buffer.from(imagem.base64, "base64"), { contentType: imagem.mime, upsert: false });
    if (e1) console.error(`[${origem}] foto não guardada: ${e1.message}`);
    const { error: e2 } = await db.from("analises_foto").insert({
      propriedade_id: propriedadeId, tipo: r.tipo ?? "outro", foto_urls: e1 ? [] : [caminho], descricao, resultado: r, origem,
    });
    if (e2) console.error(`[${origem}] análise não guardada (${e2.code}): ${e2.message}. Rodou supabase/analise-foto.sql?`);
  } catch (e) {
    console.error(`[${origem}] erro ao guardar a análise`, e);
  }
}
