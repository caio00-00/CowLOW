"use client";
/**
 * Banco local (IndexedDB via Dexie) para o modo offline.
 *  - "fila": lançamentos feitos no celular e ainda não enviados
 *  - caches: cópia local dos dados do servidor para abrir o app sem sinal
 */
import Dexie, { type Table } from "dexie";
import type { Lancamento, Lote, Pasto, Propriedade } from "./tipos";

export interface ItemFila extends Lancamento {
  criado_em: string;
  tentativas: number;
  erro?: string | null;
}

class BancoLocal extends Dexie {
  fila!: Table<ItemFila, string>;
  lancamentos!: Table<Lancamento, string>;
  propriedades!: Table<Propriedade, string>;
  lotes!: Table<Lote, string>;
  pastos!: Table<Pasto, string>;

  constructor() {
    super("cowlow");
    this.version(1).stores({
      fila: "sync_id, propriedade_id, data",
      lancamentos: "sync_id, propriedade_id, data",
      propriedades: "id, produtor_id",
      lotes: "id, propriedade_id",
      pastos: "id, propriedade_id",
    });
  }
}

let banco: BancoLocal | null = null;
export function local(): BancoLocal {
  if (!banco) banco = new BancoLocal();
  return banco;
}

export function novoSyncId(): string {
  return crypto.randomUUID();
}

/** Apaga tudo do aparelho (ao sair da conta ou apagar a conta). */
export async function limparLocal() {
  const db = local();
  await Promise.all([db.fila.clear(), db.lancamentos.clear(), db.propriedades.clear(), db.lotes.clear(), db.pastos.clear()]);
}
