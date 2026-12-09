"use client";
import { traduzirErro } from "@/lib/erros";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, ClipboardList, FileText, MessageCircle, NotebookPen, Paperclip, Send, UserRoundCheck, X } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Carregando, Vazio, cascata, dataBR, linkWhatsApp } from "@/components/ui";
import { EtiquetaStatus, LinhaDoTempo } from "@/components/StatusVisita";
import { sb } from "@/lib/supabase";
import { urlsAssinadas } from "@/lib/fotos";
import type { Usuario, Visita } from "@/lib/tipos";

const MOTIVOS = ["Pasto fraco ou falhado", "Resultado da triagem por foto", "Custo da ração alto", "Análise de solo / adubação", "Outro"];
const DIAS = ["Qualquer dia", "Segunda a sexta", "Sábado", "Manhã", "Tarde"];

function Conteudo() {
  const params = useSearchParams();
  const { propriedade, pastos, online } = useSessao();
  const [visitas, setVisitas] = useState<(Visita & { tecnico?: Pick<Usuario, "nome" | "telefone"> | null })[]>([]);
  const [carregou, setCarregou] = useState(false);
  const [laudos, setLaudos] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ pasto_id: params.get("pasto") ?? "", motivo: params.get("triagem") ? MOTIVOS[1] : MOTIVOS[0], detalhe: "", melhor_dia: DIAS[0] });
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; t: string } | null>(null);
  const [abrir, setAbrir] = useState(Boolean(params.get("pasto")));
  const [enviando, setEnviando] = useState(false);
  const triagemId = params.get("triagem");

  const carregar = useCallback(async () => {
    if (!propriedade || !navigator.onLine) return;
    const { data, error } = await sb()
      .from("visitas")
      .select("*, tecnico:usuarios!visitas_tecnico_id_fkey(nome, telefone)")
      .eq("propriedade_id", propriedade.id)
      .order("criado_em", { ascending: false });
    if (error) setMsg({ tipo: "erro", t: `Não consegui carregar seus pedidos. ${traduzirErro(error)}` });
    const vs = (data ?? []) as typeof visitas;
    setVisitas(vs);
    setCarregou(true);
    setLaudos(await urlsAssinadas(vs.flatMap((v) => (v.laudo_url ? [v.laudo_url] : [])), "laudos"));
  }, [propriedade]);
  useEffect(() => { void carregar(); }, [carregar]);

  if (!propriedade) return <Aviso>Cadastre sua propriedade primeiro, no botão de ajustes lá em cima.</Aviso>;

  async function solicitar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setEnviando(true);
    const { error } = await sb().from("visitas").insert({
      propriedade_id: propriedade!.id,
      pasto_id: form.pasto_id || null,
      triagem_id: triagemId,
      motivo: [form.motivo, form.detalhe.trim()].filter(Boolean).join(" — "),
      melhor_dia: form.melhor_dia,
    });
    setEnviando(false);
    if (error) return setMsg({ tipo: "erro", t: traduzirErro(error) });
    setMsg({ tipo: "ok", t: "Pedido enviado! A equipe vai escolher um técnico e marcar a data. Acompanhe aqui." });
    setAbrir(false);
    void carregar();
  }

  async function cancelar(v: Visita) {
    if (!confirm("Cancelar este pedido de visita?")) return;
    const { error } = await sb().from("visitas").update({ status: "cancelada" }).eq("id", v.id);
    if (error) setMsg({ tipo: "erro", t: traduzirErro(error) });
    void carregar();
  }

  const zapAdmin = process.env.NEXT_PUBLIC_WHATSAPP_EQUIPE;

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Técnico" subtitulo="Peça uma visita e acompanhe" />
      {msg && <Aviso tipo={msg.tipo}>{msg.t}</Aviso>}
      {!online && <Aviso tipo="alerta">Sem internet: pedidos e status aparecem quando o sinal voltar.</Aviso>}

      {abrir ? (
        <form onSubmit={solicitar} className="cartao animate-crescer space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="subtitulo">Pedir visita de técnico</h2>
            <button type="button" className="botao-icone h-10 w-10" onClick={() => setAbrir(false)} aria-label="Fechar"><X className="h-5 w-5" /></button>
          </div>
          {triagemId && <Aviso><span className="inline-flex items-center gap-1"><Paperclip className="h-4 w-4" /> O técnico vai ver as fotos e o resultado da triagem.</span></Aviso>}
          <label className="block"><span className="rotulo">Qual pasto?</span>
            <select className="campo" value={form.pasto_id} onChange={(e) => setForm({ ...form, pasto_id: e.target.value })}>
              <option value="">A propriedade toda</option>
              {pastos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select></label>
          <div>
            <span className="rotulo">Motivo</span>
            <div className="flex flex-wrap gap-2">
              {MOTIVOS.map((m) => (
                <button key={m} type="button" aria-pressed={form.motivo === m} onClick={() => setForm({ ...form, motivo: m })}
                  className={`chip ${form.motivo === m ? "bg-mata-900 text-white" : "bg-creme-100 text-mata-800 ring-1 ring-creme-300"}`}>{m}</button>
              ))}
            </div>
          </div>
          <label className="block"><span className="rotulo">Quer contar mais? (opcional)</span>
            <textarea className="campo min-h-24 py-3" value={form.detalhe} onChange={(e) => setForm({ ...form, detalhe: e.target.value })} /></label>
          <div>
            <span className="rotulo">Melhor dia</span>
            <div className="flex flex-wrap gap-2">
              {DIAS.map((d) => (
                <button key={d} type="button" aria-pressed={form.melhor_dia === d} onClick={() => setForm({ ...form, melhor_dia: d })}
                  className={`chip ${form.melhor_dia === d ? "bg-mata-900 text-white" : "bg-creme-100 text-mata-800 ring-1 ring-creme-300"}`}>{d}</button>
              ))}
            </div>
          </div>
          <button className="botao w-full" disabled={!online || enviando}><Send className="h-5 w-5" /> Enviar pedido</button>
        </form>
      ) : (
        <button className="botao entrada min-h-[4.5rem] w-full text-xl" onClick={() => setAbrir(true)} disabled={!online}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20"><UserRoundCheck className="h-6 w-6" /></span>
          Pedir visita de técnico
        </button>
      )}

      <h2 className="subtitulo pt-1">Meus pedidos</h2>
      {!carregou && online && <div className="space-y-3"><div className="esqueleto h-36" /><div className="esqueleto h-36" /></div>}
      {carregou && visitas.length === 0 && <Vazio icone={ClipboardList} titulo="Nenhum pedido ainda" texto="Quando pedir uma visita, ela aparece aqui com cada etapa." />}
      {visitas.map((v, i) => (
        <article key={v.id} className="cartao entrada space-y-4" style={cascata(i)}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold">{pastos.find((p) => p.id === v.pasto_id)?.nome ?? "Propriedade"}</p>
              <p className="text-sm text-mata-900/55">Pedido em {dataBR(v.criado_em)} · {v.melhor_dia}</p>
            </div>
            <EtiquetaStatus s={v.status} />
          </div>
          <LinhaDoTempo s={v.status} />
          <p className="text-base text-mata-900/80">{v.motivo}</p>
          {v.data_agendada && (
            <p className="flex items-center gap-3 rounded-2xl bg-amber-50 p-3 text-amber-950">
              <CalendarClock className="h-6 w-6 shrink-0" />
              <span>Visita marcada para <b className="num">{dataBR(v.data_agendada, true)}</b></span>
            </p>
          )}
          {v.tecnico && (
            <div className="flex items-center gap-3 rounded-2xl bg-creme-100 p-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mata-900 text-lg font-extrabold text-white">{v.tecnico.nome.charAt(0)}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm text-mata-900/55">Técnico</span><span className="block truncate font-bold">{v.tecnico.nome}</span></span>
              {v.tecnico.telefone && (
                <a className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#25D366] text-white transition active:scale-95" aria-label={`Chamar ${v.tecnico.nome} no WhatsApp`} href={linkWhatsApp(v.tecnico.telefone, `Olá ${v.tecnico.nome}, sou do ${propriedade.nome} (CowLOW), sobre a visita.`)} target="_blank" rel="noreferrer">
                  <MessageCircle className="h-6 w-6" />
                </a>
              )}
            </div>
          )}
          {v.observacoes && (
            <p className="flex gap-3 rounded-2xl bg-pasto-50 p-3 text-base"><NotebookPen className="mt-0.5 h-5 w-5 shrink-0 text-pasto-700" /> {v.observacoes}</p>
          )}
          {v.laudo_url && laudos[v.laudo_url] && (
            <a className="botao-sec w-full" href={laudos[v.laudo_url]} target="_blank" rel="noreferrer"><FileText className="h-5 w-5" /> Ver laudo do técnico</a>
          )}
          {(v.status === "solicitada" || v.status === "agendada") && (
            <div className="flex gap-2 border-t border-creme-200 pt-3">
              {zapAdmin && v.status === "solicitada" && (
                <a className="botao-sec min-h-12 flex-1 text-base" target="_blank" rel="noreferrer" href={linkWhatsApp(zapAdmin, `Olá, fiz um pedido de visita no CowLOW (${propriedade.nome}). Motivo: ${v.motivo}`)}>
                  <MessageCircle className="h-5 w-5" /> Avisar a equipe
                </a>
              )}
              <button className="botao-perigo flex-1 text-base" onClick={() => cancelar(v)}><X className="h-5 w-5" /> Cancelar pedido</button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

export default function TecnicoProdutor() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}
