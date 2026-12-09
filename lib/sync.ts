"use client";
import { sb } from "./supabase";
import { local } from "./local";
import type { Lancamento, Lote, Pasto, Propriedade } from "./tipos";

const CAMPOS_LANC = [
  "propriedade_id", "lote_id", "tipo", "categoria", "valor", "litros", "quantidade",
  "unidade", "data", "origem", "texto_original", "sync_id",
] as const;

function paraServidor(l: Lancamento) {
  const o: Record<string, unknown> = {};
  for (const c of CAMPOS_LANC) o[c] = (l as unknown as Record<string, unknown>)[c] ?? null;
  return o;
}

let sincronizando: Promise<SyncResultado> | null = null;

export interface SyncResultado {
  enviados: number;
  pendentes: number;
  erro?: string;
}

/**
 * Envia a fila e baixa os dados mais recentes.
 * O upsert usa sync_id (único no banco), então reenviar o mesmo registro nunca duplica.
 */
export function sincronizar(): Promise<SyncResultado> {
  if (sincronizando) return sincronizando;
  sincronizando = (async () => {
    const db = local();
    let enviados = 0;
    let ultimoErroDado: { message: string } | null = null;
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return { enviados: 0, pendentes: await db.fila.count() };
      }
      const { data: sessao } = await sb().auth.getSession();
      if (!sessao.session) return { enviados: 0, pendentes: await db.fila.count() };
      // celular parado muito tempo: renova o login antes de enviar
      if ((sessao.session.expires_at ?? 0) * 1000 - Date.now() < 60_000) await sb().auth.refreshSession();

      // 1) enviar fila em lotes de 50
      const fila = await db.fila.orderBy("data").toArray();
      for (let i = 0; i < fila.length; i += 50) {
        const pedaco = fila.slice(i, i + 50);
        const { error } = await sb()
          .from("lancamentos")
          .upsert(pedaco.map(paraServidor), { onConflict: "sync_id", ignoreDuplicates: true });
        let aceitos = pedaco;
        if (error) {
          // erro de dado (código 22xxx/23xxx): um registro ruim não pode travar a fila inteira.
          // Envia um por um e deixa só os ruins na fila, marcados com o erro.
          if (!/^2[23]/.test(error.code ?? "")) {
            await Promise.all(pedaco.map((p) => db.fila.update(p.sync_id, { tentativas: p.tentativas + 1, erro: error.message })));
            throw error;
          }
          aceitos = [];
          for (const item of pedaco) {
            const { error: e1 } = await sb().from("lancamentos").upsert([paraServidor(item)], { onConflict: "sync_id", ignoreDuplicates: true });
            if (e1) await db.fila.update(item.sync_id, { tentativas: item.tentativas + 1, erro: e1.message });
            else aceitos.push(item);
          }
          if (aceitos.length < pedaco.length) ultimoErroDado = error;
        }
        await db.transaction("rw", db.fila, db.lancamentos, async () => {
          await db.lancamentos.bulkPut(aceitos.map(({ criado_em: _c, tentativas: _t, erro: _e, ...l }) => l));
          await db.fila.bulkDelete(aceitos.map((p) => p.sync_id));
        });
        enviados += aceitos.length;
      }

      // 2) baixar dados do servidor
      await baixarDados(sessao.session.user.id);
      const pendentes = await db.fila.count();
      if (ultimoErroDado) return { enviados, pendentes, erro: `Algum registro tem um valor que o banco não aceitou: ${ultimoErroDado.message}. Apague e registre de novo.` };
      return { enviados, pendentes };
    } catch (e) {
      return { enviados, pendentes: await db.fila.count(), erro: e instanceof Error ? e.message : String(e) };
    } finally {
      sincronizando = null;
    }
  })();
  return sincronizando;
}

export async function baixarDados(usuarioId: string) {
  const db = local();
  const { data: props, error } = await sb().from("propriedades").select("*").eq("produtor_id", usuarioId);
  if (error) throw error;
  const ids = (props ?? []).map((p: Propriedade) => p.id);
  const desde = new Date();
  desde.setDate(desde.getDate() - 180);
  const [lotes, pastos, lancs] = ids.length
    ? await Promise.all([
        sb().from("lotes").select("*").in("propriedade_id", ids),
        sb().from("pastos").select("*").in("propriedade_id", ids).order("nome"),
        sb().from("lancamentos").select("*").in("propriedade_id", ids).gte("data", desde.toISOString().slice(0, 10)),
      ])
    : [{ data: [], error: null }, { data: [], error: null }, { data: [], error: null }];
  // se qualquer consulta falhar, não apaga a cópia local (senão o painel ficaria vazio)
  const falha = lotes.error ?? pastos.error ?? lancs.error;
  if (falha) throw falha;
  await db.transaction("rw", [db.propriedades, db.lotes, db.pastos, db.lancamentos], async () => {
    await db.propriedades.clear();
    await db.propriedades.bulkPut((props ?? []) as Propriedade[]);
    await db.lotes.clear();
    await db.lotes.bulkPut((lotes.data ?? []) as Lote[]);
    await db.pastos.clear();
    await db.pastos.bulkPut((pastos.data ?? []) as Pasto[]);
    await db.lancamentos.clear();
    await db.lancamentos.bulkPut(
      ((lancs.data ?? []) as Lancamento[]).map((l) => ({
        ...l,
        valor: l.valor === null ? null : Number(l.valor),
        litros: l.litros === null ? null : Number(l.litros),
        quantidade: l.quantidade == null ? null : Number(l.quantidade),
      })),
    );
  });
}

/** Salva um lançamento: vai para a fila local e tenta enviar em seguida. */
export async function registrarLancamento(l: Lancamento) {
  await local().fila.put({ ...l, criado_em: new Date().toISOString(), tentativas: 0 });
  void sincronizar();
}

export async function apagarLancamento(syncId: string) {
  const db = local();
  const naFila = await db.fila.get(syncId);
  if (naFila) {
    await db.fila.delete(syncId);
    return;
  }
  const { error } = await sb().from("lancamentos").delete().eq("sync_id", syncId);
  if (error) throw error;
  await db.lancamentos.delete(syncId);
}
