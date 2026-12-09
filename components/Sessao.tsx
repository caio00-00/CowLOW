"use client";
import { traduzirErro } from "@/lib/erros";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Session } from "@supabase/supabase-js";
import { sb, supabaseConfigurado } from "@/lib/supabase";
import { local, limparLocal } from "@/lib/local";
import { sincronizar } from "@/lib/sync";
import type { Lancamento, Lote, Pasto, Propriedade, Usuario } from "@/lib/tipos";

interface Ctx {
  carregando: boolean;
  sessao: Session | null;
  perfil: Usuario | null;
  online: boolean;
  pendentes: number;
  sincronizandoAgora: boolean;
  ultimoErroSync: string | null;
  propriedades: Propriedade[];
  propriedade: Propriedade | null;
  escolherPropriedade: (id: string) => void;
  lotes: Lote[];
  pastos: Pasto[];
  lancamentos: (Lancamento & { pendente?: boolean })[];
  sincronizarAgora: () => Promise<void>;
  recarregarPerfil: () => Promise<void>;
  sair: () => Promise<void>;
}

const Contexto = createContext<Ctx | null>(null);

export function useSessao() {
  const c = useContext(Contexto);
  if (!c) throw new Error("useSessao fora do ProvedorSessao");
  return c;
}

const CHAVE_PERFIL = "cowlow:perfil";
const CHAVE_PROP = "cowlow:propriedade";

export function ProvedorSessao({ children }: { children: React.ReactNode }) {
  const [carregando, setCarregando] = useState(true);
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Usuario | null>(null);
  const [online, setOnline] = useState(true);
  const [sincronizandoAgora, setSinc] = useState(false);
  const [ultimoErroSync, setErro] = useState<string | null>(null);
  const [propId, setPropId] = useState<string | null>(null);

  const carregarPerfil = useCallback(async (s: Session | null) => {
    if (!s) {
      setPerfil(null);
      return;
    }
    const salvo = localStorage.getItem(CHAVE_PERFIL);
    if (salvo) {
      try {
        const p = JSON.parse(salvo) as Usuario;
        if (p.id === s.user.id) setPerfil(p);
      } catch {
        localStorage.removeItem(CHAVE_PERFIL);
      }
    }
    if (navigator.onLine) {
      const { data } = await sb().from("usuarios").select("*").eq("id", s.user.id).maybeSingle();
      if (data) {
        setPerfil(data as Usuario);
        localStorage.setItem(CHAVE_PERFIL, JSON.stringify(data));
      }
    }
  }, []);

  const sincronizarAgora = useCallback(async () => {
    setSinc(true);
    const r = await sincronizar();
    setErro(r.erro ? traduzirErro(r.erro) : null);
    setSinc(false);
  }, []);

  useEffect(() => {
    setOnline(navigator.onLine);
    setPropId(localStorage.getItem(CHAVE_PROP));
    if (!supabaseConfigurado()) {
      setCarregando(false);
      return;
    }
    sb().auth.getSession().then(async ({ data }) => {
      setSessao(data.session);
      // Com o perfil guardado no celular, abre na hora; a atualização pela rede vem depois.
      const salvo = localStorage.getItem(CHAVE_PERFIL);
      let idSalvo: string | null = null;
      try { idSalvo = salvo ? (JSON.parse(salvo) as Usuario).id : null; } catch { /* perfil corrompido: recarrega */ }
      if (data.session && idSalvo === data.session.user.id) {
        void carregarPerfil(data.session);
      } else {
        await carregarPerfil(data.session);
      }
      setCarregando(false);
      if (data.session) void sincronizarAgora();
    });
    const { data: sub } = sb().auth.onAuthStateChange((evento, s) => {
      setSessao(s);
      if (evento === "SIGNED_IN") void carregarPerfil(s).then(() => sincronizarAgora());
      if (evento === "SIGNED_OUT") setPerfil(null);
    });
    const ficouOnline = () => {
      setOnline(true);
      void sincronizarAgora();
    };
    const ficouOffline = () => setOnline(false);
    window.addEventListener("online", ficouOnline);
    window.addEventListener("offline", ficouOffline);
    const timer = setInterval(() => {
      if (navigator.onLine) void sincronizar().then((r) => setErro(r.erro ? traduzirErro(r.erro) : null));
    }, 30000);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("online", ficouOnline);
      window.removeEventListener("offline", ficouOffline);
      clearInterval(timer);
    };
  }, [carregarPerfil, sincronizarAgora]);

  const pendentes = useLiveQuery(() => local().fila.count(), [], 0);
  const propriedades = useLiveQuery(() => local().propriedades.toArray(), [], [] as Propriedade[]);
  const propriedade = useMemo(
    () => propriedades.find((p) => p.id === propId) ?? propriedades[0] ?? null,
    [propriedades, propId],
  );
  const pid = propriedade?.id ?? "-";
  const lotes = useLiveQuery(() => local().lotes.where("propriedade_id").equals(pid).toArray(), [pid], [] as Lote[]);
  const pastos = useLiveQuery(() => local().pastos.where("propriedade_id").equals(pid).toArray(), [pid], [] as Pasto[]);
  const lancamentos = useLiveQuery(
    async () => {
      const [servidor, fila] = await Promise.all([
        local().lancamentos.where("propriedade_id").equals(pid).toArray(),
        local().fila.where("propriedade_id").equals(pid).toArray(),
      ]);
      const ids = new Set(servidor.map((l) => l.sync_id));
      const todos = [...servidor, ...fila.filter((f) => !ids.has(f.sync_id)).map((f) => ({ ...f, pendente: true }))];
      return todos.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
    },
    [pid],
    [] as (Lancamento & { pendente?: boolean })[],
  );

  const escolherPropriedade = (id: string) => {
    localStorage.setItem(CHAVE_PROP, id);
    setPropId(id);
  };

  const sair = async () => {
    await sb().auth.signOut();
    localStorage.removeItem(CHAVE_PERFIL);
    localStorage.removeItem(CHAVE_PROP);
    await limparLocal();
    window.location.href = "/entrar";
  };

  return (
    <Contexto.Provider
      value={{
        carregando, sessao, perfil, online, pendentes, sincronizandoAgora, ultimoErroSync,
        propriedades, propriedade, escolherPropriedade, lotes, pastos, lancamentos,
        sincronizarAgora, recarregarPerfil: () => carregarPerfil(sessao), sair,
      }}
    >
      {children}
    </Contexto.Provider>
  );
}
