"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cliente: SupabaseClient | null = null;

export function supabaseConfigurado() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
}

/** Cliente do navegador. A sessão fica no localStorage, então continua válida sem internet. */
export function sb(): SupabaseClient {
  if (!cliente) {
    cliente = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://localhost",
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ?? "anon",
      { auth: { persistSession: true, autoRefreshToken: true } },
    );
  }
  return cliente;
}

/**
 * Cabeçalho para chamar as rotas /api com o token do usuário.
 * Renova o token antes se ele estiver vencido ou perto de vencer (celular parado muito tempo).
 */
export async function cabecalhoAuth(forcarRenovacao = false): Promise<Record<string, string>> {
  const { data } = await sb().auth.getSession();
  let sessao = data.session;
  const venceEm = (sessao?.expires_at ?? 0) * 1000 - Date.now();
  if (sessao && (forcarRenovacao || venceEm < 60_000)) {
    const { data: nova } = await sb().auth.refreshSession();
    if (nova.session) sessao = nova.session;
  }
  const token = sessao?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
