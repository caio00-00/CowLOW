"use client";
import { traduzirErro } from "@/lib/erros";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  Bot, CalendarClock, ChartColumn, ChevronDown, ClipboardList, Eye, EyeOff, House, Images, MessageCircle, MessagesSquare, Mic, ScanSearch,
  ShieldCheck, ShieldX, TriangleAlert, UserRoundCheck, UsersRound, type LucideIcon,
} from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Guarda, Segmento, Selo, TopoEquipe, Vazio, cascata, dataBR, linkWhatsApp } from "@/components/ui";
import { EtiquetaStatus } from "@/components/StatusVisita";
import { ContextoVisita } from "@/components/ContextoVisita";
import { sb } from "@/lib/supabase";
import type { MensagemChat, Papel, Usuario, Visita } from "@/lib/tipos";

type Aba = "pedidos" | "conversas" | "usuarios" | "uso";
type VisitaAdmin = Visita & {
  propriedades: { nome: string; municipio: string | null; usuarios: { nome: string; telefone: string | null } | null } | null;
  pastos: { nome: string } | null;
  tecnico: { nome: string; telefone: string | null } | null;
};
type ConversaAdmin = { id: string; mensagens: MensagemChat[]; contexto: { sugerir_tecnico?: boolean; fora_do_tema?: boolean }; atualizado_em: string; usuarios: { nome: string } | null };

const ABAS: { v: Aba; r: string; icone: LucideIcon }[] = [
  { v: "pedidos", r: "Pedidos", icone: ClipboardList },
  { v: "conversas", r: "Conversas", icone: MessagesSquare },
  { v: "usuarios", r: "Usuários", icone: UsersRound },
  { v: "uso", r: "Uso", icone: ChartColumn },
];

function Painel() {
  const { sair } = useSessao();
  const [aba, setAba] = useState<Aba>("pedidos");
  return (
    <>
      <TopoEquipe
        papel="Administrador"
        aoSair={sair}
        extra={
          <>
            <Link href="/produtor" className="botao-icone" aria-label="Ver como produtor" title="Ver como produtor"><House className="h-5 w-5" /></Link>
            <Link href="/tecnico" className="botao-icone" aria-label="Ver como técnico" title="Ver como técnico"><UserRoundCheck className="h-5 w-5" /></Link>
          </>
        }
      />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-5">
        <h1 className="titulo entrada">Painel do administrador</h1>
        <nav className="segmento entrada grid-cols-4" style={cascata(1)} aria-label="Seções">
          {ABAS.map(({ v, r, icone: I }) => (
            <button key={v} aria-pressed={aba === v} onClick={() => setAba(v)} className="flex-col gap-0.5 py-2 text-sm sm:flex-row sm:gap-2 sm:text-base">
              <I className="h-5 w-5" /> {r}
            </button>
          ))}
        </nav>
        <div key={aba} className="animate-subir">
          {aba === "pedidos" && <Pedidos />}
          {aba === "conversas" && <Conversas />}
          {aba === "usuarios" && <Usuarios />}
          {aba === "uso" && <Uso />}
        </div>
      </main>
    </>
  );
}

function Pedidos() {
  const [visitas, setVisitas] = useState<VisitaAdmin[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [tecnicos, setTecnicos] = useState<Usuario[]>([]);
  const [so, setSo] = useState<"novos" | "todos">("novos");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);

  const carregar = useCallback(async () => {
    let q = sb().from("visitas")
      .select("*, propriedades(nome, municipio, usuarios(nome, telefone)), pastos(nome), tecnico:usuarios!visitas_tecnico_id_fkey(nome, telefone)")
      .order("criado_em", { ascending: false });
    if (so === "novos") q = q.eq("status", "solicitada");
    const [{ data, error }, { data: ts }] = await Promise.all([q, sb().from("usuarios").select("*").eq("papel", "tecnico").order("nome")]);
    if (error) setMsg({ ok: false, t: `Não consegui carregar os pedidos. ${traduzirErro(error)}` });
    setVisitas((data ?? []) as VisitaAdmin[]);
    setTecnicos((ts ?? []) as Usuario[]);
    setCarregou(true);
  }, [so]);
  useEffect(() => { void carregar(); }, [carregar]);

  return (
    <section className="space-y-4">
      <Segmento rotulo="Filtrar pedidos" valor={so} aoMudar={setSo} opcoes={[{ v: "novos", r: "Pedidos novos" }, { v: "todos", r: "Todos" }]} />
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.t}</Aviso>}
      {tecnicos.length === 0 && carregou && <Aviso tipo="alerta">Nenhum técnico cadastrado. Na aba Usuários, mude o papel de alguém para “técnico”.</Aviso>}
      {!carregou && <div className="space-y-3"><div className="esqueleto h-40" /><div className="esqueleto h-40" /></div>}
      {carregou && visitas.length === 0 && <Vazio icone={ClipboardList} titulo="Nenhum pedido" texto={so === "novos" ? "Não há pedidos esperando técnico." : undefined} />}
      {visitas.map((v, i) => (
        <ItemPedido key={v.id} i={i} v={v} tecnicos={tecnicos} aoSalvar={(m) => { setMsg(m); void carregar(); }} />
      ))}
    </section>
  );
}

function ItemPedido({ v, i, tecnicos, aoSalvar }: { v: VisitaAdmin; i: number; tecnicos: Usuario[]; aoSalvar: (m: { ok: boolean; t: string }) => void }) {
  const [tec, setTec] = useState(v.tecnico_id ?? "");
  const [data, setData] = useState(v.data_agendada ? v.data_agendada.slice(0, 16) : "");
  const [ver, setVer] = useState(false);
  const t = tecnicos.find((x) => x.id === tec);

  async function atribuir() {
    const { error } = await sb().from("visitas").update({ tecnico_id: tec, data_agendada: new Date(data).toISOString(), status: "agendada" }).eq("id", v.id);
    aoSalvar(error ? { ok: false, t: traduzirErro(error) } : { ok: true, t: "Técnico atribuído e visita agendada." });
  }

  return (
    <article className="cartao entrada space-y-4" style={cascata(i)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-lg font-extrabold">{v.propriedades?.nome}{v.pastos ? ` · ${v.pastos.nome}` : ""}</p>
          <p className="text-sm text-mata-900/55">{v.propriedades?.usuarios?.nome} · {v.propriedades?.municipio ?? "—"} · pedido em {dataBR(v.criado_em)}</p>
          <p>{v.motivo} <span className="text-mata-900/50">({v.melhor_dia})</span></p>
          {v.tecnico && (
            <p className="flex items-center gap-1.5 text-base"><UserRoundCheck className="h-4 w-4 text-pasto-600" /> <b>{v.tecnico.nome}</b>
              {v.data_agendada && <span className="flex items-center gap-1 text-mata-900/60"><CalendarClock className="ml-1 h-4 w-4" /> {dataBR(v.data_agendada, true)}</span>}
            </p>
          )}
        </div>
        <EtiquetaStatus s={v.status} />
      </div>
      <button className="flex items-center gap-2 text-base font-bold text-pasto-700" onClick={() => setVer(!ver)}>
        {ver ? <EyeOff className="h-5 w-5" /> : <Images className="h-5 w-5" />} {ver ? "Esconder contexto" : "Ver fotos e contexto"}
      </button>
      {ver && <div className="animate-surgir"><ContextoVisita propriedadeId={v.propriedade_id} pastoId={v.pasto_id} triagemId={v.triagem_id} /></div>}
      {(v.status === "solicitada" || v.status === "agendada") && (
        <div className="grid gap-2 rounded-2xl bg-creme-100 p-3 sm:grid-cols-[1fr_1fr_auto]">
          <select className="campo bg-white" value={tec} onChange={(e) => setTec(e.target.value)} aria-label="Técnico">
            <option value="">Escolha o técnico</option>
            {tecnicos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
          <input type="datetime-local" className="campo bg-white" value={data} onChange={(e) => setData(e.target.value)} aria-label="Data e hora" />
          <button className="botao" disabled={!tec || !data} onClick={atribuir}>Atribuir</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {t?.telefone && v.status !== "cancelada" && (
          <a className="botao-sec min-h-12 flex-1 text-base" target="_blank" rel="noreferrer"
            href={linkWhatsApp(t.telefone, `Olá ${t.nome}! Nova visita CowLOW: ${v.propriedades?.nome} (${v.propriedades?.municipio ?? ""}). Motivo: ${v.motivo}. ${data ? `Data: ${dataBR(data, true)}.` : ""} Detalhes no painel do técnico.`)}>
            <MessageCircle className="h-5 w-5 text-[#1da851]" /> Avisar o técnico
          </a>
        )}
        {v.propriedades?.usuarios?.telefone && v.status === "agendada" && (
          <a className="botao-sec min-h-12 flex-1 text-base" target="_blank" rel="noreferrer"
            href={linkWhatsApp(v.propriedades.usuarios.telefone, `Olá ${v.propriedades.usuarios.nome}! Sua visita do CowLOW foi marcada${v.data_agendada ? ` para ${dataBR(v.data_agendada, true)}` : ""}${v.tecnico ? ` com ${v.tecnico.nome}` : ""}.`)}>
            <MessageCircle className="h-5 w-5 text-[#1da851]" /> Avisar o produtor
          </a>
        )}
      </div>
    </article>
  );
}

function Conversas() {
  const [cs, setCs] = useState<ConversaAdmin[] | null>(null);
  useEffect(() => {
    sb().from("conversas").select("id, mensagens, contexto, atualizado_em, usuarios(nome)").order("atualizado_em", { ascending: false }).limit(50)
      .then(({ data }) => setCs((data ?? []) as unknown as ConversaAdmin[]));
  }, []);
  return (
    <section className="space-y-3">
      <Aviso>
        Revise aqui as respostas do assistente (tarefa do integrante de Agropecuária).
        <span className="mt-1 flex flex-wrap gap-3 text-sm">
          <span className="inline-flex items-center gap-1"><TriangleAlert className="h-4 w-4 text-amber-600" /> fora do tema</span>
          <span className="inline-flex items-center gap-1"><UserRoundCheck className="h-4 w-4 text-terra-700" /> sugeriu técnico</span>
        </span>
      </Aviso>
      {cs === null && <div className="esqueleto h-20" />}
      {cs?.length === 0 && <Vazio icone={MessagesSquare} titulo="Nenhuma conversa ainda" />}
      {cs?.map((c, i) => (
        <details key={c.id} className="cartao entrada group p-4" style={cascata(i)}>
          <summary className="flex cursor-pointer items-center gap-3">
            <Selo icone={Bot} cor="creme" tamanho="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold">{c.usuarios?.nome || "Produtor"}</span>
              <span className="block text-sm text-mata-900/55">{c.mensagens.length} mensagens · {dataBR(c.atualizado_em, true)}</span>
            </span>
            {c.contexto?.fora_do_tema && <TriangleAlert className="h-5 w-5 text-amber-600" aria-label="Fora do tema" />}
            {c.contexto?.sugerir_tecnico && <UserRoundCheck className="h-5 w-5 text-terra-700" aria-label="Sugeriu técnico" />}
            <ChevronDown className="h-5 w-5 text-mata-900/40 transition-transform duration-300 group-open:rotate-180" />
          </summary>
          <div className="mt-4 space-y-2 border-t border-creme-200 pt-4">
            {c.mensagens.map((m, k) => (
              <div key={k} className={`flex ${m.papel === "produtor" ? "justify-end" : "justify-start"}`}>
                <p className={`max-w-[88%] rounded-2xl px-3 py-2 text-base whitespace-pre-wrap ${m.papel === "produtor" ? "bg-mata-900 text-white" : "bg-creme-100"}`}>{m.texto}</p>
              </div>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}

function Usuarios() {
  const [us, setUs] = useState<Usuario[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const carregar = useCallback(() => {
    sb().from("usuarios").select("*").order("criado_em", { ascending: false }).then(({ data }) => setUs((data ?? []) as Usuario[]));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  async function mudar(id: string, papel: Papel) {
    const { error } = await sb().from("usuarios").update({ papel }).eq("id", id);
    setMsg(error ? { ok: false, t: traduzirErro(error) } : { ok: true, t: "Papel atualizado." });
    carregar();
  }
  return (
    <section className="space-y-3">
      {msg && <Aviso tipo={msg.ok ? "ok" : "erro"}>{msg.t}</Aviso>}
      {us === null && <div className="esqueleto h-20" />}
      {us?.map((u, i) => (
        <div key={u.id} className="cartao entrada flex items-center gap-3 p-4" style={cascata(i)}>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mata-900 text-lg font-extrabold text-white">{(u.nome || "?").charAt(0).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-extrabold">{u.nome || "(sem nome)"}</p>
            <p className="flex items-center gap-1 text-sm text-mata-900/55">
              {u.telefone ?? "sem telefone"} ·
              {u.consentimento_lgpd_em ? <><ShieldCheck className="h-4 w-4 text-pasto-600" /> LGPD</> : <><ShieldX className="h-4 w-4 text-mata-900/40" /> sem LGPD</>}
            </p>
          </div>
          <select className="min-h-12 rounded-xl border border-creme-300 bg-creme-50 px-3 font-bold focus:ring-4 focus:ring-pasto-600/15 focus:outline-none" value={u.papel} onChange={(e) => mudar(u.id, e.target.value as Papel)} aria-label={`Papel de ${u.nome}`}>
            <option value="produtor">Produtor</option>
            <option value="tecnico">Técnico</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      ))}
    </section>
  );
}

function Uso() {
  const [n, setN] = useState<Record<string, number | null>>({});
  useEffect(() => {
    const contar = async (t: string) => (await sb().from(t).select("*", { count: "exact", head: true })).count;
    (async () => {
      const semana = new Date(Date.now() - 7 * 86400000).toISOString();
      const [produtores, tecnicos, propriedades, lancamentos, voz, lancSemana, triagens, visitas, realizadas, conversas] = await Promise.all([
        sb().from("usuarios").select("*", { count: "exact", head: true }).eq("papel", "produtor").then((r) => r.count),
        sb().from("usuarios").select("*", { count: "exact", head: true }).eq("papel", "tecnico").then((r) => r.count),
        contar("propriedades"),
        contar("lancamentos"),
        sb().from("lancamentos").select("*", { count: "exact", head: true }).in("origem", ["voz", "whatsapp", "telegram"]).then((r) => r.count),
        sb().from("lancamentos").select("*", { count: "exact", head: true }).gte("criado_em", semana).then((r) => r.count),
        contar("triagens"),
        contar("visitas"),
        sb().from("visitas").select("*", { count: "exact", head: true }).eq("status", "realizada").then((r) => r.count),
        contar("conversas"),
      ]);
      setN({ produtores, tecnicos, propriedades, lancamentos, voz, lancSemana, triagens, visitas, realizadas, conversas });
    })();
  }, []);
  const itens: [string, string, LucideIcon][] = [
    ["produtores", "Produtores", UsersRound], ["tecnicos", "Técnicos", UserRoundCheck], ["propriedades", "Propriedades", House],
    ["lancamentos", "Registros (total)", ClipboardList], ["voz", "Registros por voz, WhatsApp ou Telegram", Mic], ["lancSemana", "Registros nos últimos 7 dias", CalendarClock],
    ["triagens", "Triagens por foto", ScanSearch], ["visitas", "Pedidos de técnico", Eye], ["realizadas", "Visitas realizadas", ShieldCheck],
    ["conversas", "Conversas com o assistente", MessagesSquare],
  ];
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {itens.map(([k, r, I], i) => (
        <div key={k} className="cartao entrada space-y-2 p-4" style={cascata(i)}>
          <Selo icone={I} tamanho="sm" cor={i % 3 === 0 ? "mata" : i % 3 === 1 ? "pasto" : "creme"} />
          {n[k] === undefined ? <div className="esqueleto h-9 w-16" /> : <p className="num animate-crescer text-3xl font-extrabold">{n[k] ?? "—"}</p>}
          <p className="text-sm leading-snug font-semibold text-mata-900/60">{r}</p>
        </div>
      ))}
    </section>
  );
}

export default function Admin() {
  return (
    <Guarda papeis={["admin"]}>
      <Painel />
    </Guarda>
  );
}
