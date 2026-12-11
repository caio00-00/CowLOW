"use client";
import { traduzirErro } from "@/lib/erros";
import { postarApi } from "@/lib/api";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowRight, Camera, ChevronDown, ChevronLeft, ImagePlus, MessagesSquare, RotateCcw, ScanSearch, Sun, UserRoundCheck, X,
} from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Simbolo, Vazio, cascata, dataBR } from "@/components/ui";
import { ResultadoTriagem, SeloSituacao } from "@/components/ResultadoTriagem";
import { notaPasto, situacaoPorNota } from "@/lib/analise";
import { PERGUNTAS_TRIAGEM } from "@/lib/perguntas";
import { sb } from "@/lib/supabase";
import { enviarFoto, urlsAssinadas } from "@/lib/fotos";
import type { Triagem } from "@/lib/tipos";
import { analiseFotoAtiva } from "@/lib/recursos";

type Passo = "lista" | "fotos" | "perguntas" | "analisando" | "resultado";
const NOMES_PASSO = ["Fotos", "Perguntas", "Análise", "Resultado"];
const DICAS = ["Uma de longe, mostrando o pasto inteiro", "Uma de perto do capim (folhas e touceira)", "Uma do chão: falhas, cupim, erosão", "Com luz do dia, sem contra-luz"];
/** o que cada foto deve mostrar, na ordem */
const VAGAS = ["De longe", "De perto do capim", "Do chão", "Extra"];
const COR_NOTA = { bom: "bg-pasto-500", atencao: "bg-amber-500", problema: "bg-red-500" };

export default function PastoDetalhe() {
  const { id } = useParams<{ id: string }>();
  const { sessao, pastos, online } = useSessao();
  const pasto = pastos.find((p) => p.id === id);
  const [triagens, setTriagens] = useState<Triagem[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [passo, setPasso] = useState<Passo>("lista");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [atual, setAtual] = useState<Triagem | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    if (!navigator.onLine) return;
    const { data } = await sb().from("triagens").select("*").eq("pasto_id", id).order("data", { ascending: false });
    const ts = (data ?? []) as Triagem[];
    setTriagens(ts);
    setUrls(await urlsAssinadas(ts.flatMap((t) => t.foto_urls)));
  }, [id]);
  useEffect(() => { void carregar(); }, [carregar]);

  const previas = arquivos.map((a) => URL.createObjectURL(a));
  const respondidas = Object.keys(respostas).length;
  const previa = notaPasto(respostas);
  /** nota da triagem anterior a esta (para mostrar se o pasto melhorou) */
  const notaAntes = (t: Triagem) => {
    const i = triagens.findIndex((x) => x.id === t.id);
    const antes = (i === -1 ? triagens : triagens.slice(i + 1)).find((x) => typeof x.resultado?.nota === "number");
    return antes?.resultado?.nota ?? null;
  };

  async function analisar() {
    setErro(null);
    setPasso("analisando");
    try {
      const caminhos = await Promise.all(arquivos.map((a, i) => enviarFoto(sessao!.user.id, id, a, i))).catch((e) => {
        throw new Error(`Não consegui enviar as fotos. ${traduzirErro(e)}`);
      });
      const j = await postarApi<{ triagem: Triagem }>("/api/triagem", { pasto_id: id, fotos: caminhos, respostas });
      setAtual(j.triagem as Triagem);
      setPasso("resultado");
      void carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "A análise falhou. Tente de novo.");
      setPasso("perguntas");
    }
  }

  const fechar = () => { setPasso("lista"); setArquivos([]); setRespostas({}); };

  if (!pasto) return <Aviso>Pasto não encontrado. <Link href="/produtor/pastos" className="font-bold underline">Voltar</Link></Aviso>;

  const passos: Passo[] = ["fotos", "perguntas", "analisando", "resultado"];
  const indice = passos.indexOf(passo);

  return (
    <div className="space-y-5">
      <Cabecalho
        titulo={pasto.nome}
        subtitulo={[pasto.tipo_capim, pasto.area_ha ? `${pasto.area_ha} ha` : null].filter(Boolean).join(" · ") || undefined}
        voltar={passo === "lista" ? "/produtor/pastos" : undefined}
        acao={passo !== "lista" && passo !== "analisando" ? (
          <button className="botao-icone" onClick={fechar} aria-label="Fechar triagem"><X className="h-6 w-6" /></button>
        ) : undefined}
      />

      {passo !== "lista" && (
        <div aria-label={`Passo ${indice + 1} de 4`}>
          <div className="flex gap-1.5">
            {passos.map((p, i) => (
              <div key={p} className="h-2 flex-1 overflow-hidden rounded-full bg-creme-200">
                <div className={`h-full rounded-full bg-pasto-600 transition-all duration-500 ${i <= indice ? "w-full" : "w-0"}`} />
              </div>
            ))}
          </div>
          <p className="mt-2 text-sm font-bold text-mata-900/55">Passo {indice + 1} de 4 · {NOMES_PASSO[indice]}</p>
        </div>
      )}

      {passo === "lista" && (
        <>
          {online ? (
            <button className="botao entrada min-h-[4.5rem] w-full text-xl" onClick={() => setPasso("fotos")}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20"><Camera className="h-6 w-6" /></span>
              Nova triagem por foto
            </button>
          ) : (
            <Aviso tipo="alerta">A triagem por foto precisa de internet para a análise. Tire as fotos agora e faça a triagem quando tiver sinal.</Aviso>
          )}
          {analiseFotoAtiva() && (
            <Link href="/produtor/foto" className="cartao entrada flex items-center gap-3 p-4 transition active:scale-[0.98]">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-terra-100 text-terra-700"><ScanSearch className="h-6 w-6" /></span>
              <span className="flex-1 text-base"><b>Foto de outra coisa?</b> Vaca, úbere, ferida, carrapato, cocho ou silagem.</span>
              <ArrowRight className="h-5 w-5 text-mata-900/40" />
            </Link>
          )}
          <h2 className="subtitulo pt-1">Triagens anteriores</h2>
          {triagens.length === 0 && <Vazio icone={ScanSearch} titulo="Nenhuma triagem ainda" texto="Faça a primeira para ver como está este pasto." />}
          <div className="space-y-3">
            {triagens.map((t, i) => (
              <details key={t.id} className="cartao entrada group p-4" style={cascata(i + 1)}>
                <summary className="flex cursor-pointer items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-creme-200">
                    {urls[t.foto_urls[0]] ? <img src={urls[t.foto_urls[0]]} alt="" className="h-full w-full object-cover" /> : <ScanSearch className="h-6 w-6 text-mata-800" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold">{dataBR(t.data)}</p>
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-mata-900/55">
                      {t.resultado ? <SeloSituacao r={t.resultado} /> : "Sem resultado"}
                      {t.resultado?.recomenda_tecnico && <><UserRoundCheck className="h-4 w-4 text-terra-700" /> técnico</>}
                    </p>
                  </div>
                  <ChevronDown className="h-5 w-5 text-mata-900/40 transition-transform duration-300 group-open:rotate-180" />
                </summary>
                <div className="mt-4 space-y-4 border-t border-creme-200 pt-4">
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {t.foto_urls.map((f) => urls[f] && <img key={f} src={urls[f]} alt="Foto do pasto" className="h-24 w-24 shrink-0 rounded-2xl object-cover" />)}
                  </div>
                  {t.resultado && <ResultadoTriagem r={t.resultado} anterior={notaAntes(t)} />}
                </div>
              </details>
            ))}
          </div>
        </>
      )}

      {passo === "fotos" && (
        <section className="cartao animate-subir space-y-5">
          <div>
            <h2 className="subtitulo">Tire de 2 a 4 fotos</h2>
            <ul className="mt-3 space-y-2">
              {DICAS.map((d, i) => (
                <li key={d} className="flex items-center gap-3 text-base text-mata-900/75">
                  {i === 3 ? <Sun className="h-5 w-5 shrink-0 text-amber-600" /> : <Camera className="h-5 w-5 shrink-0 text-pasto-600" />} {d}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {previas.map((u, i) => (
              <div key={i} className="relative animate-crescer">
                <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-2xl object-cover" />
                <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2.5 py-0.5 text-sm font-bold text-white">{i + 1} · {VAGAS[i]}</span>
                <button className="absolute top-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition active:scale-90" onClick={() => setArquivos(arquivos.filter((_, k) => k !== i))} aria-label="Remover foto">
                  <X className="h-5 w-5" />
                </button>
              </div>
            ))}
            {arquivos.length < 4 && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-pasto-500 bg-pasto-50 text-pasto-700 transition active:scale-95">
                <ImagePlus className="h-10 w-10" strokeWidth={1.8} />
                <span className="font-bold">Adicionar foto</span>
                <span className="text-sm font-semibold text-pasto-700/75">{VAGAS[arquivos.length]}</span>
                <input type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) setArquivos([...arquivos, f]); e.target.value = ""; }} />
              </label>
            )}
          </div>
          {arquivos.length < 4 && (
            <label className="block cursor-pointer text-center font-bold text-pasto-700 underline underline-offset-4">
              Ou escolher fotos da galeria
              <input type="file" accept="image/*" multiple className="hidden"
                onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) setArquivos([...arquivos, ...fs].slice(0, 4)); e.target.value = ""; }} />
            </label>
          )}
          <button className="botao w-full" disabled={arquivos.length < 2} onClick={() => setPasso("perguntas")}>
            {arquivos.length < 2 ? `Faltam ${2 - arquivos.length} foto${2 - arquivos.length > 1 ? "s" : ""}` : <>Continuar <ArrowRight className="h-5 w-5" /></>}
          </button>
        </section>
      )}

      {passo === "perguntas" && (
        <section className="space-y-4">
          <h2 className="subtitulo">Responda o que você vê</h2>
          {PERGUNTAS_TRIAGEM.map((q, i) => (
            <fieldset key={q.id} className="cartao entrada p-4" style={cascata(i)}>
              <legend className="sr-only">{q.texto}</legend>
              <p aria-hidden className="mb-3 flex gap-2 font-bold">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold transition ${respostas[q.id] ? "bg-pasto-600 text-white" : "bg-creme-200 text-mata-900/50"}`}>{i + 1}</span>
                {q.texto}
              </p>
              <div className="flex flex-wrap gap-2">
                {q.opcoes.map((o) => (
                  <button key={o} type="button" onClick={() => setRespostas({ ...respostas, [q.id]: o })} aria-pressed={respostas[q.id] === o}
                    className={`chip ${respostas[q.id] === o ? "bg-mata-900 text-white" : "bg-creme-100 text-mata-800 ring-1 ring-creme-300"}`}>
                    {o}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          {respondidas >= 5 && (
            <div className="cartao animate-surgir p-4">
              <div className="flex items-end justify-between">
                <p className="font-bold text-mata-900/70">Nota pelas respostas</p>
                <p><span className="text-2xl font-extrabold">{previa.nota}</span><span className="font-bold text-mata-900/50">/100</span></p>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-creme-200">
                <div className={`h-full rounded-full transition-all duration-500 ${COR_NOTA[situacaoPorNota(previa.nota)]}`} style={{ width: `${Math.max(4, previa.nota)}%` }} />
              </div>
              {previa.motivos.length > 0 && <p className="mt-2 text-sm text-mata-900/60">Pesou mais: {previa.motivos.slice(0, 3).map((m) => m.texto).join(", ")}. A foto completa a nota.</p>}
            </div>
          )}
          <div className="sticky bottom-28 z-10 rounded-3xl bg-creme-100/90 p-1 backdrop-blur">
            <div className="grid grid-cols-[auto_1fr] gap-3">
              <button className="botao-sec px-4" onClick={() => setPasso("fotos")} aria-label="Voltar"><ChevronLeft className="h-6 w-6" /></button>
              <button className="botao" disabled={respondidas < 5 || !online} onClick={analisar}>
                <ScanSearch className="h-5 w-5" /> {respondidas < 5 ? `Responda mais ${5 - respondidas}` : "Analisar"}
              </button>
            </div>
          </div>
        </section>
      )}

      {passo === "analisando" && (
        <div className="cartao flex animate-surgir flex-col items-center gap-4 py-12 text-center">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <span className="absolute inset-0 animate-spin rounded-full border-4 border-pasto-100 border-t-pasto-600" />
            <Simbolo className="h-16 animate-flutuar" />
          </div>
          <p className="subtitulo">Enviando fotos e analisando…</p>
          <p className="text-mata-900/55">Pode levar até 1 minuto. Não feche esta tela.</p>
        </div>
      )}

      {passo === "resultado" && atual?.resultado && (
        <section className="cartao animate-crescer space-y-5">
          <h2 className="subtitulo">Resultado da triagem</h2>
          {!atual.resultado.fotos_adequadas ? (
            <>
              <Aviso tipo="alerta">
                <p className="font-bold">As fotos não deram para avaliar bem.</p>
                <p>{atual.resultado.problema_fotos}</p>
              </Aviso>
              <button className="botao w-full" onClick={() => { setArquivos([]); setPasso("fotos"); }}><RotateCcw className="h-5 w-5" /> Tirar novas fotos</button>
            </>
          ) : (
            <ResultadoTriagem r={atual.resultado} anterior={notaAntes(atual)} />
          )}
          <div className="space-y-3">
            {atual.resultado.fotos_adequadas && atual.resultado.recomenda_tecnico && (
              <Aviso tipo="alerta">
                <p className="font-bold">Vale chamar um técnico{atual.resultado.urgencia === "alta" ? " logo" : ""}.</p>
                <p>A foto não substitui a análise de solo nem a avaliação de um técnico de confiança da sua região.</p>
              </Aviso>
            )}
            <Link href={`/produtor/assistente?triagem=${atual.id}`} className="botao-sec w-full">
              <MessagesSquare className="h-5 w-5" /> Tirar dúvida sobre o resultado
            </Link>
            <button className="w-full py-3 font-bold text-mata-900/55" onClick={fechar}>Concluir</button>
          </div>
        </section>
      )}
    </div>
  );
}
