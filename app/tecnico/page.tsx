"use client";
import { traduzirErro } from "@/lib/erros";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Check, ChevronDown, ClipboardList, FileUp, MapPin, MessageCircle, Navigation, X } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, BarraConexao, Guarda, Segmento, TopoEquipe, Vazio, cascata, dataBR, linkWhatsApp } from "@/components/ui";
import { EtiquetaStatus, LinhaDoTempo } from "@/components/StatusVisita";
import { ContextoVisita } from "@/components/ContextoVisita";
import { sb } from "@/lib/supabase";
import type { StatusVisita, Visita } from "@/lib/tipos";

type VisitaCompleta = Visita & {
  propriedades: { nome: string; municipio: string | null; latitude: number | null; longitude: number | null; produtor_id: string; usuarios: { nome: string; telefone: string | null } | null } | null;
  pastos: { nome: string; tipo_capim: string | null } | null;
};

type Filtro = StatusVisita | "abertas";

function Pedidos() {
  const { sessao, perfil, sair } = useSessao();
  const [visitas, setVisitas] = useState<VisitaCompleta[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("abertas");
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; t: string } | null>(null);

  const carregar = useCallback(async () => {
    let q = sb()
      .from("visitas")
      .select("*, propriedades(nome, municipio, latitude, longitude, produtor_id, usuarios(nome, telefone)), pastos(nome, tipo_capim)")
      .order("data_agendada", { ascending: true, nullsFirst: true });
    if (perfil?.papel === "tecnico") q = q.eq("tecnico_id", sessao!.user.id);
    q = filtro === "abertas" ? q.in("status", ["solicitada", "agendada"]) : q.eq("status", filtro);
    const { data, error } = await q;
    if (error) setMsg({ tipo: "erro", t: traduzirErro(error) });
    setVisitas((data ?? []) as VisitaCompleta[]);
    setCarregou(true);
  }, [filtro, perfil, sessao]);
  useEffect(() => { void carregar(); }, [carregar]);

  async function atualizar(id: string, dados: Partial<Visita>) {
    const { error } = await sb().from("visitas").update(dados).eq("id", id);
    setMsg(error ? { tipo: "erro", t: traduzirErro(error) } : { tipo: "ok", t: "Pedido atualizado." });
    void carregar();
  }

  return (
    <>
      <TopoEquipe papel="Técnico" aoSair={sair} />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-5">
        <div className="entrada">
          <p className="text-lg text-mata-900/60">Painel do técnico</p>
          <h1 className="titulo">Olá, {perfil?.nome?.split(" ")[0]}</h1>
        </div>
        <div className="entrada" style={cascata(1)}>
          <Segmento
            rotulo="Filtrar pedidos"
            valor={filtro}
            aoMudar={(f) => { setFiltro(f); setCarregou(false); }}
            opcoes={[{ v: "abertas", r: "Abertas" }, { v: "realizada", r: "Realizadas" }, { v: "cancelada", r: "Canceladas" }]}
          />
        </div>
        {msg && <Aviso tipo={msg.tipo}>{msg.t}</Aviso>}
        {!carregou && <div className="space-y-3"><div className="esqueleto h-32" /><div className="esqueleto h-32" /></div>}
        {carregou && visitas.length === 0 && <Vazio icone={ClipboardList} titulo="Nenhum pedido aqui" texto="Quando a equipe atribuir uma visita a você, ela aparece nesta lista." />}

        {visitas.map((v, i) => {
          const p = v.propriedades;
          const prod = p?.usuarios;
          const aberto = aberta === v.id;
          return (
            <article key={v.id} className="cartao entrada space-y-3" style={cascata(i + 2)}>
              <button className="flex w-full items-start justify-between gap-3 text-left" onClick={() => setAberta(aberto ? null : v.id)} aria-expanded={aberto}>
                <div className="min-w-0 space-y-1">
                  <p className="text-lg font-extrabold">{p?.nome}{v.pastos ? ` · ${v.pastos.nome}` : ""}</p>
                  <p className="flex items-center gap-1 text-base text-mata-900/55"><MapPin className="h-4 w-4" /> {prod?.nome} · {p?.municipio ?? "—"}</p>
                  <p className="text-base">{v.motivo}</p>
                  {v.data_agendada && <p className="flex items-center gap-1.5 font-bold text-amber-800"><CalendarClock className="h-5 w-5" /> {dataBR(v.data_agendada, true)}</p>}
                </div>
                <div className="flex flex-col items-end gap-2">
                  <EtiquetaStatus s={v.status} />
                  <ChevronDown className={`h-5 w-5 text-mata-900/40 transition-transform duration-300 ${aberto ? "rotate-180" : ""}`} />
                </div>
              </button>

              {aberto && (
                <FormVisita v={v} prodTel={prod?.telefone ?? null} prodNome={prod?.nome ?? ""} propNome={p?.nome ?? ""} lat={p?.latitude ?? null} lon={p?.longitude ?? null}
                  produtorId={p?.produtor_id ?? ""} atualizar={atualizar} />
              )}
            </article>
          );
        })}
      </main>
    </>
  );
}

function FormVisita({ v, prodTel, prodNome, propNome, lat, lon, produtorId, atualizar }: {
  v: VisitaCompleta; prodTel: string | null; prodNome: string; propNome: string; lat: number | null; lon: number | null; produtorId: string;
  atualizar: (id: string, d: Partial<Visita>) => Promise<void>;
}) {
  const [data, setData] = useState(v.data_agendada ? v.data_agendada.slice(0, 16) : "");
  const [obs, setObs] = useState(v.observacoes ?? "");
  const [laudo, setLaudo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function concluir() {
    setOcupado(true);
    let laudo_url = v.laudo_url;
    if (laudo) {
      const ext = laudo.name.split(".").pop() || "pdf";
      const caminho = `${produtorId}/${v.id}-${Date.now()}.${ext}`;
      const { error } = await sb().storage.from("laudos").upload(caminho, laudo, { contentType: laudo.type || undefined });
      if (error) { alert("Não consegui enviar o laudo. " + traduzirErro(error)); setOcupado(false); return; }
      laudo_url = caminho;
    }
    await atualizar(v.id, { status: "realizada", observacoes: obs || null, laudo_url });
    setOcupado(false);
  }

  return (
    <div className="animate-surgir space-y-4 border-t border-creme-200 pt-4">
      <LinhaDoTempo s={v.status} />
      <p className="text-sm text-mata-900/55">Pedido em {dataBR(v.criado_em)} · prefere: {v.melhor_dia}</p>
      <div className="grid grid-cols-2 gap-2">
        {prodTel && (
          <a className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-3 font-bold text-white transition active:scale-95" target="_blank" rel="noreferrer"
            href={linkWhatsApp(prodTel, `Olá ${prodNome}, sou o técnico do CowLOW sobre a visita no ${propNome}.${data ? ` Data: ${dataBR(data, true)}.` : ""}`)}>
            <MessageCircle className="h-5 w-5" /> WhatsApp
          </a>
        )}
        {lat && lon && (
          <a className="botao-sec min-h-12 text-base" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${lat},${lon}`}>
            <Navigation className="h-5 w-5" /> Como chegar
          </a>
        )}
      </div>
      <ContextoVisita propriedadeId={v.propriedade_id} pastoId={v.pasto_id} triagemId={v.triagem_id} />

      {(v.status === "solicitada" || v.status === "agendada") && (
        <div className="space-y-3 rounded-2xl bg-creme-100 p-4">
          <label className="block"><span className="rotulo">Data e hora da visita</span>
            <input type="datetime-local" className="campo bg-white" value={data} onChange={(e) => setData(e.target.value)} /></label>
          <button className="botao w-full" disabled={!data || ocupado} onClick={() => atualizar(v.id, { status: "agendada", data_agendada: new Date(data).toISOString() })}>
            <CalendarClock className="h-5 w-5" /> {v.status === "solicitada" ? "Aceitar e agendar" : "Mudar data"}
          </button>
        </div>
      )}
      {v.status === "agendada" && (
        <div className="space-y-3">
          <label className="block"><span className="rotulo">Observações para o produtor</span>
            <textarea className="campo min-h-28 py-3" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="O que viu, o que recomenda, se precisa de análise de solo…" /></label>
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-creme-300 p-4 transition active:bg-creme-100">
            <FileUp className="h-6 w-6 shrink-0 text-pasto-600" />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">Laudo (PDF ou foto, opcional)</span>
              <span className="block truncate text-sm text-mata-900/55">{laudo ? laudo.name : "Toque para escolher o arquivo"}</span>
            </span>
            <input type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => setLaudo(e.target.files?.[0] ?? null)} />
          </label>
          <button className="botao w-full" disabled={ocupado} onClick={concluir}><Check className="h-5 w-5" strokeWidth={2.6} /> Concluir visita</button>
        </div>
      )}
      {v.status !== "realizada" && v.status !== "cancelada" && (
        <button className="botao-perigo w-full" onClick={() => confirm("Cancelar este pedido?") && atualizar(v.id, { status: "cancelada" })}><X className="h-5 w-5" /> Cancelar pedido</button>
      )}
    </div>
  );
}

export default function PainelTecnico() {
  return (
    <Guarda papeis={["tecnico", "admin"]}>
      <BarraConexao />
      <Pedidos />
    </Guarda>
  );
}
