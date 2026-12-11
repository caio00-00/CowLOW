import "server-only";
/**
 * Assistente compartilhado entre o app (/api/assistente) e os bots de WhatsApp e Telegram.
 * Monta o contexto com os números do produtor, chama a IA com o prompt fechado e grava a conversa.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { chamarIAJSON, ErroHttp } from "./servidor";
import { SCHEMA_ASSISTENTE, SISTEMA_ASSISTENTE } from "./prompts/assistente";
import { assistenteDemo, demoDeReserva, modoDemo, type DadosDemo } from "./demo";
import { hojeISO, porAnimal, resumir, semanas } from "./calculos";
import { NOME_CATEGORIA, type Categoria, type Lancamento, type MensagemChat, type Triagem } from "./tipos";

const Resp = z.object({ resposta: z.string(), sugerir_tecnico: z.boolean(), fora_do_tema: z.boolean() });

const r$ = (v: number | null) => (v === null ? "sem dado" : `R$ ${v.toFixed(2).replace(".", ",")}`);

export interface PedidoAssistente {
  /** cliente do Supabase: o do usuário (app, RLS) ou o do servidor (WhatsApp, sempre filtrado pelo usuário) */
  db: SupabaseClient;
  usuarioId: string;
  nome: string;
  mensagem: string;
  conversa_id?: string | null;
  triagem_id?: string | null;
  canal: "app" | "whatsapp" | "telegram";
}

export async function responderAssistente(p: PedidoAssistente): Promise<{ conversa_id: string | undefined; resposta: string; sugerir_tecnico: boolean }> {
  const { db, usuarioId, nome, mensagem, conversa_id, triagem_id, canal } = p;
  // ---- contexto do próprio produtor (RLS limita aos dados dele) ----
  const { data: props } = await db.from("propriedades").select("*").eq("produtor_id", usuarioId);
  const prop = props?.[0];
  let contexto = `Produtor: ${nome || "sem nome"}.\n`;
  let triagemUsada: string | null = null;
  const demo: DadosDemo = { r: null, semanas: [], animal: null, triagem: null };
  if (prop) {
    const desde = new Date();
    desde.setDate(desde.getDate() - 60);
    const [{ data: lancs }, { data: pastos }, { data: visitas }, { data: lotes }] = await Promise.all([
      db.from("lancamentos").select("tipo,categoria,valor,litros,quantidade,unidade,data").eq("propriedade_id", prop.id).gte("data", desde.toISOString().slice(0, 10)),
      db.from("pastos").select("id,nome,tipo_capim,area_ha").eq("propriedade_id", prop.id),
      db.from("visitas").select("status,motivo,data_agendada").eq("propriedade_id", prop.id).order("criado_em", { ascending: false }).limit(3),
      db.from("lotes").select("nome,categoria,qtd_animais").eq("propriedade_id", prop.id),
    ]);
    const ls = (lancs ?? []).map((l) => ({
      ...l,
      valor: l.valor === null ? null : Number(l.valor),
      litros: l.litros === null ? null : Number(l.litros),
      quantidade: l.quantidade === null ? null : Number(l.quantidade),
    })) as Lancamento[];
    const ref = prop.preco_leite_referencia ? Number(prop.preco_leite_referencia) : null;
    const r = resumir(ls, ref);
    const sem = semanas(ls, ref).slice(0, 5);
    const desde30 = new Date();
    desde30.setDate(desde30.getDate() - 30);
    const a = porAnimal(ls.filter((l) => l.data >= hojeISO(desde30)), (lotes ?? []).map((l) => ({ ...l, qtd_animais: Number(l.qtd_animais) })), ref);
    Object.assign(demo, { r, semanas: sem, animal: a.totalAnimais > 0 ? a : null });
    contexto +=
      `Propriedade: ${prop.nome}, ${prop.municipio ?? "município não informado"}, ${prop.area_ha ?? "?"} ha.\n` +
      `Últimos 60 dias: gastos ${r$(r.gastos)}, leite ${r.litrosProduzidos} L, custo por litro ${r$(r.custoPorLitro)}, ` +
      `custo de ração+volumoso por litro ${r$(r.custoAlimentacaoPorLitro)}, preço médio recebido ${r$(r.precoMedio)}${r.precoUsadoEhReferencia ? " (referência informada)" : ""}, lucro por litro ${r$(r.lucroPorLitro)}.\n` +
      `Gastos por categoria: ${(Object.entries(r.porCategoria) as [Categoria, number][]).filter(([, v]) => v > 0).map(([c, v]) => `${NOME_CATEGORIA[c]} ${r$(v)}`).join("; ") || "nenhum"}.\n` +
      `Semanas recentes (custo/L vs preço): ${sem.map((s) => `${s.inicio}: ${r$(s.resumo.custoPorLitro)} vs ${r$(s.resumo.precoMedio)}${s.emAndamento ? " (semana em andamento, incompleta)" : s.prejuizo ? " PREJUÍZO" : ""}`).join(" | ") || "sem dados"}.\n` +
      `Rebanho: ${(lotes ?? []).map((l) => `${l.nome} ${l.qtd_animais}`).join(", ") || "não cadastrado"}.\n` +
      (a.totalAnimais > 0
        ? `Por animal, últimos 30 dias: leite ${a.litrosPorVacaDia === null ? "?" : a.litrosPorVacaDia.toFixed(1)} L por vaca/dia; valor do leite ${r$(a.receitaPorVaca)} por vaca; ` +
          `gasto ${r$(a.custoPorAnimal)} por animal; ração+volumoso ${r$(a.custoAlimentacaoPorAnimal)} por animal; saldo ${r$(a.saldoPorVaca)} por vaca` +
          `${a.consumo.length ? `; consumo: ${a.consumo.map((c) => `${NOME_CATEGORIA[c.categoria]} ${c.porAnimal.toFixed(1)} ${c.unidade} por animal`).join(", ")}` : ""}.\n`
        : "") +
      `Pastos: ${(pastos ?? []).map((p) => `${p.nome}${p.tipo_capim ? ` (${p.tipo_capim})` : ""}`).join(", ") || "nenhum"}.\n` +
      `Pedidos de técnico recentes: ${(visitas ?? []).map((v) => `${v.status}${v.motivo ? ` – ${v.motivo}` : ""}`).join("; ") || "nenhum"}.\n`;

    // triagem citada (ou a mais recente)
    const ids = (pastos ?? []).map((p) => p.id);
    if (ids.length) {
      const q = db.from("triagens").select("*").in("pasto_id", ids).not("resultado", "is", null).order("data", { ascending: false }).limit(1);
      const { data: ts } = triagem_id ? await db.from("triagens").select("*").eq("id", triagem_id).in("pasto_id", ids).limit(1) : await q;
      const t = ts?.[0] as Triagem | undefined;
      if (t?.resultado) {
        triagemUsada = t.id;
        const nomePasto = pastos?.find((p) => p.id === t.pasto_id)?.nome;
        demo.triagem = { pasto: nomePasto ?? "pasto", resumo: t.resultado.resumo, recomendaTecnico: t.resultado.recomenda_tecnico };
        contexto +=
          `Triagem por foto mais relevante (${t.data.slice(0, 10)}, pasto ${nomePasto}): confiança ${t.resultado.confianca}; ` +
          `resumo: ${t.resultado.resumo}; indícios: ${t.resultado.indicios.map((i) => i.titulo).join(", ") || "nenhum"}; ` +
          `recomenda técnico: ${t.resultado.recomenda_tecnico ? "sim" : "não"}.\n`;
      }
    }
  } else {
    contexto += "Ainda não cadastrou propriedade.\n";
  }

  // ---- histórico ----
  type Conversa = { id: string; mensagens: MensagemChat[] };
  let conversa: Conversa | null = null;
  if (conversa_id) {
    const { data } = await db.from("conversas").select("id,mensagens").eq("id", conversa_id).eq("usuario_id", usuarioId).maybeSingle();
    conversa = (data as Conversa | null) ?? null;
  }
  const historico = (conversa?.mensagens ?? []).slice(-16);
  const msgs: Anthropic.Beta.BetaMessageParam[] = historico.map((m) => ({
    role: m.papel === "produtor" ? "user" : "assistant",
    content: m.texto,
  }));
  msgs.push({ role: "user", content: mensagem });

  const chamar = () =>
    chamarIAJSON({
      system: `${SISTEMA_ASSISTENTE}\n\n<contexto_do_produtor>\n${contexto}</contexto_do_produtor>`,
      effort: "low",
      schema: SCHEMA_ASSISTENTE as unknown as Record<string, unknown>,
      messages: msgs,
    });
  let bruto: unknown;
  if (modoDemo()) bruto = assistenteDemo(mensagem, demo);
  else if (demoDeReserva()) {
    try {
      bruto = await chamar();
    } catch (e) {
      console.error("IA falhou; usando resposta de demonstração", e);
      bruto = assistenteDemo(mensagem, demo);
    }
  } else bruto = await chamar();
  const v = Resp.safeParse(bruto);
  if (!v.success) throw new ErroHttp(502, "A IA respondeu de forma incompleta. Tente de novo.");

  // ---- registra pergunta e resposta (revisão da equipe) ----
  const agora = new Date().toISOString();
  const novas: MensagemChat[] = [
    ...(conversa?.mensagens ?? []),
    { papel: "produtor", texto: mensagem, em: agora, canal },
    { papel: "assistente", texto: v.data.resposta, em: agora, canal },
  ];
  const ctx = { triagem_id: triagemUsada, sugerir_tecnico: v.data.sugerir_tecnico, fora_do_tema: v.data.fora_do_tema };
  let id = conversa?.id;
  if (id) {
    await db.from("conversas").update({ mensagens: novas, contexto: ctx, atualizado_em: agora }).eq("id", id).eq("usuario_id", usuarioId);
  } else {
    const { data } = await db.from("conversas").insert({ usuario_id: usuarioId, mensagens: novas, contexto: ctx }).select("id").single();
    id = data?.id;
  }

  return { conversa_id: id, resposta: v.data.resposta, sugerir_tecnico: v.data.sugerir_tecnico };
}
