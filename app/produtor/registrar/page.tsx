"use client";
import { traduzirErro } from "@/lib/erros";
import { useState } from "react";
import { Check, Clock3, History, Keyboard, MessageCircle, Mic, Plus, Sparkles, Square, Trash2, X } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Selo, Vazio, cascata, dataBR } from "@/components/ui";
import { ICONE_CATEGORIA, ICONE_TIPO } from "@/components/icones";
import { useVoz } from "@/lib/voz";
import { interpretarFrase, type LancamentoInterpretado } from "@/lib/interpretar";
import { apagarLancamento, registrarLancamento } from "@/lib/sync";
import { novoSyncId } from "@/lib/local";
import { numero, reais } from "@/lib/calculos";
import { NOME_CATEGORIA, NOME_TIPO, type Categoria, type TipoLancamento } from "@/lib/tipos";

interface Rascunho extends LancamentoInterpretado {
  texto: string;
  origem: "voz" | "texto";
  lote_id: string | null;
}

const EXEMPLOS = [
  "comprei 10 sacos de ração por 600 reais",
  "tirei 180 litros de leite",
  "vendi 1500 litros a 2,50 o litro",
  "paguei 150 reais de vacina",
];

const COR_TIPO = { gasto: "terra", leite: "ceu", venda: "pasto" } as const;

export default function Registrar() {
  const { propriedade, lotes, lancamentos, online } = useSessao();
  const [texto, setTexto] = useState("");
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  const entender = (frase: string, origem: "voz" | "texto") => {
    setSalvo(null);
    const r = interpretarFrase(frase);
    setRascunho({ ...r, tipo: r.tipo ?? "gasto", categoria: r.categoria ?? (r.tipo === "gasto" || !r.tipo ? "outros" : null), texto: frase, origem, lote_id: null });
  };
  const voz = useVoz((t) => {
    setTexto(t);
    entender(t, "voz");
  });

  const manual = (tipo: TipoLancamento) => {
    setSalvo(null);
    const hoje = new Date();
    const d = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    setRascunho({ tipo, categoria: tipo === "gasto" ? "racao" : null, valor: null, litros: null, quantidade: null, unidade: null, data: d, faltando: [], texto: "", origem: "texto", lote_id: null });
  };

  const muda = <K extends keyof Rascunho>(k: K, v: Rascunho[K]) => setRascunho((r) => (r ? { ...r, [k]: v } : r));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));

  const valido =
    rascunho &&
    rascunho.tipo &&
    (rascunho.tipo === "leite" ? (rascunho.litros ?? 0) > 0 : (rascunho.valor ?? 0) > 0) &&
    (rascunho.tipo !== "venda" || (rascunho.litros ?? 0) > 0);

  async function confirmar() {
    if (!rascunho || !propriedade || !valido) return;
    await registrarLancamento({
      propriedade_id: propriedade.id,
      lote_id: rascunho.lote_id,
      tipo: rascunho.tipo!,
      categoria: rascunho.tipo === "gasto" ? rascunho.categoria : null,
      valor: rascunho.tipo === "leite" ? null : rascunho.valor,
      litros: rascunho.tipo === "gasto" ? null : rascunho.litros,
      quantidade: rascunho.tipo === "gasto" ? rascunho.quantidade : null,
      unidade: rascunho.tipo === "gasto" ? rascunho.unidade : null,
      data: rascunho.data,
      origem: rascunho.origem,
      texto_original: rascunho.texto || null,
      sync_id: novoSyncId(),
    });
    setSalvo(online ? "Registro salvo!" : "Registro guardado no celular. Será enviado quando voltar a internet.");
    setRascunho(null);
    setTexto("");
  }

  if (!propriedade) return <Aviso>Cadastre sua propriedade primeiro, no botão de ajustes lá em cima.</Aviso>;

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Registrar" subtitulo="Gastos, leite tirado e vendas" />

      {!rascunho && (
        <>
          {/* microfone grande */}
          <div className="cartao entrada flex flex-col items-center gap-4 py-8 text-center">
            <div className="relative flex h-40 w-40 items-center justify-center">
              {voz.ouvindo && (
                <>
                  <span className="absolute inset-4 animate-onda rounded-full bg-red-500" aria-hidden />
                  <span className="absolute inset-4 animate-onda rounded-full bg-red-500 [animation-delay:0.6s]" aria-hidden />
                  <span className="absolute inset-4 animate-onda rounded-full bg-red-500 [animation-delay:1.2s]" aria-hidden />
                </>
              )}
              {!voz.ouvindo && <span className="absolute inset-2 rounded-full bg-pasto-100" aria-hidden />}
              <button
                onClick={voz.ouvindo ? voz.parar : voz.ouvir}
                className={`relative flex h-32 w-32 items-center justify-center rounded-full text-white shadow-[0_16px_32px_-10px_rgba(76,138,26,0.8)] transition duration-300 active:scale-95 ${voz.ouvindo ? "bg-red-600 shadow-red-600/50" : "bg-pasto-600 hover:bg-pasto-700"}`}
                aria-label={voz.ouvindo ? "Parar de ouvir" : "Falar"}
              >
                {voz.ouvindo ? <Square className="h-12 w-12 fill-current" /> : <Mic className="h-16 w-16" strokeWidth={2} />}
              </button>
            </div>
            <p className="text-xl font-extrabold">{voz.ouvindo ? "Estou ouvindo… fale agora" : "Toque e fale o que aconteceu"}</p>
            {voz.ouvindo && <p className="text-base text-mata-900/55">Pode fazer pausas. Toque no quadrado quando terminar.</p>}
            {voz.parcial && <p className="animate-surgir text-xl text-mata-900/70 italic">“{voz.parcial}”</p>}
            {voz.erro && <Aviso tipo="alerta">{voz.erro}</Aviso>}
            {!voz.suportado && <p className="text-base text-mata-900/55">Este navegador não tem reconhecimento de voz. Digite abaixo.</p>}
          </div>

          <form
            className="cartao entrada space-y-3"
            style={cascata(1)}
            onSubmit={(e) => {
              e.preventDefault();
              if (texto.trim()) entender(texto.trim(), "texto");
            }}
          >
            <label className="rotulo flex items-center gap-2" htmlFor="frase"><Keyboard className="h-5 w-5 text-pasto-600" /> Ou escreva</label>
            <div className="flex gap-2">
              <input id="frase" className="campo" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="ex.: comprei 10 sacos de ração" />
              <button className="botao shrink-0 px-4" disabled={!texto.trim()} aria-label="Entender">
                <Sparkles className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {EXEMPLOS.map((ex) => (
                <button type="button" key={ex} className="rounded-full bg-creme-100 px-3.5 py-2 text-sm font-semibold text-mata-800 ring-1 ring-creme-300 transition active:scale-95 active:bg-pasto-50" onClick={() => { setTexto(ex); entender(ex, "texto"); }}>
                  {ex}
                </button>
              ))}
            </div>
          </form>

          <div className="entrada grid grid-cols-3 gap-3" style={cascata(2)}>
            {(["gasto", "leite", "venda"] as const).map((t) => {
              const I = ICONE_TIPO[t];
              return (
                <button key={t} className="cartao flex flex-col items-center gap-2 p-4 transition active:scale-95" onClick={() => manual(t)}>
                  <Selo icone={I} cor={COR_TIPO[t]} />
                  <span className="flex items-center gap-1 text-sm leading-tight font-bold"><Plus className="h-4 w-4" />{NOME_TIPO[t]}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {salvo && <Aviso tipo="ok">{salvo}</Aviso>}

      {rascunho && (
        <section className="cartao animate-crescer space-y-5 ring-2 ring-pasto-500">
          <div className="flex items-start gap-3">
            <Selo icone={Sparkles} cor="mata" />
            <div className="min-w-0 flex-1">
              <h2 className="subtitulo">Confere se entendi certo</h2>
              {rascunho.texto && <p className="text-mata-900/60 italic">“{rascunho.texto}”</p>}
            </div>
          </div>
          {rascunho.faltando.length > 0 && <Aviso tipo="alerta">Não entendi tudo. Complete os campos abaixo.</Aviso>}

          <div className="segmento grid-cols-3" role="group" aria-label="Tipo de registro">
            {(["gasto", "leite", "venda"] as const).map((t) => {
              const I = ICONE_TIPO[t];
              return (
                <button key={t} type="button" aria-pressed={rascunho.tipo === t} onClick={() => muda("tipo", t)} className="flex-col gap-0.5 py-2 text-sm">
                  <I className="h-5 w-5" /> {t === "gasto" ? "Gasto" : t === "leite" ? "Leite" : "Venda"}
                </button>
              );
            })}
          </div>

          {rascunho.tipo === "gasto" && (
            <div>
              <span className="rotulo">Com o quê?</span>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(NOME_CATEGORIA) as Categoria[]).map((c) => {
                  const I = ICONE_CATEGORIA[c];
                  const ativo = (rascunho.categoria ?? "outros") === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => muda("categoria", c)}
                      aria-pressed={ativo}
                      className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-sm leading-tight font-bold transition active:scale-95 ${ativo ? "bg-mata-900 text-white" : "bg-creme-100 text-mata-800 ring-1 ring-creme-300"}`}
                    >
                      <I className="h-6 w-6" strokeWidth={2.2} />
                      {NOME_CATEGORIA[c].split(" (")[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {rascunho.tipo !== "leite" && (
            <label className="block">
              <span className="rotulo">{rascunho.tipo === "venda" ? "Total recebido" : "Valor pago"}</span>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-xl font-extrabold text-mata-900/40">R$</span>
                <input className="campo num pl-14 text-2xl font-extrabold" inputMode="decimal" value={rascunho.valor ?? ""} onChange={(e) => muda("valor", num(e.target.value))} />
              </div>
            </label>
          )}

          {rascunho.tipo !== "gasto" && (
            <label className="block">
              <span className="rotulo">{rascunho.tipo === "venda" ? "Litros vendidos" : "Litros tirados"}</span>
              <div className="relative">
                <input className="campo num pr-12 text-2xl font-extrabold" inputMode="decimal" value={rascunho.litros ?? ""} onChange={(e) => muda("litros", num(e.target.value))} />
                <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xl font-extrabold text-mata-900/40">L</span>
              </div>
            </label>
          )}

          {rascunho.tipo === "gasto" && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="rotulo">Quantidade</span>
                <input className="campo" inputMode="decimal" value={rascunho.quantidade ?? ""} onChange={(e) => muda("quantidade", num(e.target.value))} />
              </label>
              <label className="block">
                <span className="rotulo">Unidade</span>
                <input className="campo" value={rascunho.unidade ?? ""} onChange={(e) => muda("unidade", e.target.value || null)} placeholder="saco, kg…" />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="rotulo">Dia</span>
              <input className="campo" type="date" value={rascunho.data} onChange={(e) => muda("data", e.target.value)} />
            </label>
            {lotes.length > 0 && (
              <label className="block">
                <span className="rotulo">Lote (opcional)</span>
                <select className="campo" value={rascunho.lote_id ?? ""} onChange={(e) => muda("lote_id", e.target.value || null)}>
                  <option value="">Todos</option>
                  {lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                </select>
              </label>
            )}
          </div>

          {rascunho.tipo === "venda" && rascunho.valor && rascunho.litros ? (
            <p className="rounded-2xl bg-pasto-50 px-4 py-3 text-base font-semibold text-mata-800">Preço: <span className="num">{reais(rascunho.valor / rascunho.litros)}</span> por litro</p>
          ) : null}

          <div className="grid grid-cols-[auto_1fr] gap-3">
            <button className="botao-sec px-4" onClick={() => setRascunho(null)} aria-label="Cancelar"><X className="h-6 w-6" /></button>
            <button className="botao" onClick={confirmar} disabled={!valido}><Check className="h-6 w-6" strokeWidth={2.6} /> Salvar registro</button>
          </div>
        </section>
      )}

      <section className="cartao entrada" style={cascata(3)}>
        <h2 className="subtitulo mb-2 flex items-center gap-2"><History className="h-5 w-5 text-pasto-600" /> Últimos registros</h2>
        {lancamentos.length === 0 && <Vazio icone={History} titulo="Nenhum registro ainda" texto="Fale ou escreva o primeiro gasto ou o leite de hoje." />}
        <ul className="divide-y divide-creme-200">
          {lancamentos.slice(0, 30).map((l) => {
            const I = l.tipo === "gasto" ? ICONE_CATEGORIA[(l.categoria ?? "outros") as Categoria] : ICONE_TIPO[l.tipo];
            return (
              <li key={l.sync_id} className="flex items-center gap-3 py-3">
                <Selo icone={I} cor={l.tipo === "gasto" ? "terra" : COR_TIPO[l.tipo]} tamanho="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">
                    {l.tipo === "gasto" ? NOME_CATEGORIA[(l.categoria ?? "outros") as Categoria].split(" (")[0] : NOME_TIPO[l.tipo]}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-2 text-sm text-mata-900/55">
                    {dataBR(l.data)}
                    {l.origem === "voz" && <span className="inline-flex items-center gap-0.5"><Mic className="h-3.5 w-3.5" /> voz</span>}
                    {l.origem === "whatsapp" && <span className="inline-flex items-center gap-0.5"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</span>}
                    {l.pendente && <span className="inline-flex items-center gap-0.5 font-semibold text-amber-700"><Clock3 className="h-3.5 w-3.5" /> aguardando envio</span>}
                  </p>
                </div>
                <div className="num text-right font-extrabold">
                  {l.tipo !== "leite" && <p className={l.tipo === "gasto" ? "text-terra-700" : "text-pasto-700"}>{l.tipo === "gasto" ? "−" : "+"}{reais(Number(l.valor))}</p>}
                  {l.tipo !== "gasto" && <p className={l.tipo === "venda" ? "text-sm text-mata-900/55" : ""}>{numero(Number(l.litros))} L</p>}
                </div>
                <button
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-mata-900/35 transition hover:text-red-700 active:bg-red-50 active:text-red-700"
                  aria-label="Apagar registro"
                  onClick={async () => {
                    if (!confirm("Apagar este registro?")) return;
                    try { await apagarLancamento(l.sync_id); } catch (e) { alert(`Não consegui apagar. ${navigator.onLine ? traduzirErro(e) : "Para apagar um registro já enviado é preciso internet."}`); }
                  }}
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
