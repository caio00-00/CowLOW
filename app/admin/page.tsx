"use client";
import { traduzirErro } from "@/lib/erros";
import { useCallback, useEffect, useState } from "react";
import {
  Bot, Camera, CalendarClock, ChartColumn, ChevronDown, ClipboardList, House, MessagesSquare, Mic, ScanSearch,
  ShieldCheck, ShieldX, TriangleAlert, UserRoundCheck, UsersRound, type LucideIcon,
} from "lucide-react";
import { useSessao } from "@/components/Sessao";
import Link from "next/link";
import { Aviso, Guarda, Selo, TopoEquipe, Vazio, cascata, dataBR } from "@/components/ui";
import { sb } from "@/lib/supabase";
import { analiseFotoAtiva } from "@/lib/recursos";
import type { MensagemChat, Papel, Usuario } from "@/lib/tipos";

type Aba = "conversas" | "usuarios" | "uso";
type ConversaAdmin = { id: string; mensagens: MensagemChat[]; contexto: { sugerir_tecnico?: boolean; fora_do_tema?: boolean }; atualizado_em: string; usuarios: { nome: string } | null };

const ABAS: { v: Aba; r: string; icone: LucideIcon }[] = [
  { v: "conversas", r: "Conversas", icone: MessagesSquare },
  { v: "usuarios", r: "Usuários", icone: UsersRound },
  { v: "uso", r: "Uso", icone: ChartColumn },
];

function Painel() {
  const { sair } = useSessao();
  const [aba, setAba] = useState<Aba>("uso");
  return (
    <>
      <TopoEquipe
        papel="Administrador"
        aoSair={sair}
        extra={<Link href="/produtor" className="botao-icone" aria-label="Ver como produtor" title="Ver como produtor"><House className="h-5 w-5" /></Link>}
      />
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-5">
        <h1 className="titulo entrada">Painel do administrador</h1>
        <nav className="segmento entrada grid-cols-3" style={cascata(1)} aria-label="Seções">
          {ABAS.map(({ v, r, icone: I }) => (
            <button key={v} aria-pressed={aba === v} onClick={() => setAba(v)} className="flex-col gap-0.5 py-2 text-sm sm:flex-row sm:gap-2 sm:text-base">
              <I className="h-5 w-5" /> {r}
            </button>
          ))}
        </nav>
        <div key={aba} className="animate-subir">
          {aba === "conversas" && <Conversas />}
          {aba === "usuarios" && <Usuarios />}
          {aba === "uso" && <Uso />}
        </div>
      </main>
    </>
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
          <span className="inline-flex items-center gap-1"><UserRoundCheck className="h-4 w-4 text-terra-700" /> indicou técnico ou veterinário</span>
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
            {c.contexto?.sugerir_tecnico && <UserRoundCheck className="h-5 w-5 text-terra-700" aria-label="Indicou técnico ou veterinário" />}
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
      const [produtores, propriedades, lancamentos, voz, lancSemana, triagens, analises, conversas] = await Promise.all([
        sb().from("usuarios").select("*", { count: "exact", head: true }).eq("papel", "produtor").then((r) => r.count),
        contar("propriedades"),
        contar("lancamentos"),
        sb().from("lancamentos").select("*", { count: "exact", head: true }).in("origem", ["voz", "whatsapp", "telegram"]).then((r) => r.count),
        sb().from("lancamentos").select("*", { count: "exact", head: true }).gte("criado_em", semana).then((r) => r.count),
        contar("triagens"),
        contar("analises_foto"),
        contar("conversas"),
      ]);
      setN({ produtores, propriedades, lancamentos, voz, lancSemana, triagens, analises, conversas });
    })();
  }, []);
  const itens: [string, string, LucideIcon][] = [
    ["produtores", "Produtores", UsersRound], ["propriedades", "Propriedades", House],
    ["lancamentos", "Registros (total)", ClipboardList], ["voz", "Registros por voz, WhatsApp ou Telegram", Mic], ["lancSemana", "Registros nos últimos 7 dias", CalendarClock],
    ["triagens", "Triagens do pasto", ScanSearch], ...(analiseFotoAtiva() ? [["analises", "Análises por foto", Camera] as [string, string, LucideIcon]] : []),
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
