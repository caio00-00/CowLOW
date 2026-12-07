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

/** Cabeçalho para chamar as rotas /api com o token do usuário. */
export async function cabecalhoAuth(): Promise<Record<string, string>> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
