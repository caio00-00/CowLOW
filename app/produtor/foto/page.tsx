"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { analiseFotoAtiva } from "@/lib/recursos";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight, Bandage, Beef, Bug, Camera, ChevronDown, Droplets, ImagePlus, Milk, MessageCircle, RotateCcw, ScanSearch,
  Send, Sparkles, Sprout, Stethoscope, Wheat, X, type LucideIcon,
} from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Simbolo, Vazio, cascata, dataBR } from "@/components/ui";
import { ResultadoTriagem, SeloSituacao } from "@/components/ResultadoTriagem";
import { postarApi } from "@/lib/api";
import { traduzirErro } from "@/lib/erros";
import { sb } from "@/lib/supabase";
import { enviarFoto, urlsAssinadas } from "@/lib/fotos";
import { DICAS_FOTO, quemChamar } from "@/lib/analise";
import { NOME_TIPO_FOTO, type AnaliseFoto, type TipoFoto } from "@/lib/tipos";

type Escolha = TipoFoto | "auto";
type Passo = "inicio" | "fotos" | "analisando" | "resultado";

const OPCOES: { v: Escolha; r: string; icone: LucideIcon }[] = [
  { v: "auto", r: "Não sei, descubra", icone: Sparkles },
  { v: "vaca", r: "Vaca magra ou doente", icone: Beef },
  { v: "ubere", r: "Úbere e tetos", icone: Milk },
  { v: "ferimento", r: "Ferida ou casco", icone: Bandage },
  { v: "parasitas", r: "Carrapato e mosca", icone: Bug },
  { v: "cocho_agua", r: "Cocho, sal e água", icone: Droplets },
  { v: "alimento", r: "Silagem e ração", icone: Wheat },
  { v: "fezes", r: "Fezes (bosta)", icone: ScanSearch },
  { v: "pasto", r: "Pasto (foto rápida)", icone: Sprout },
];
const ICONE_TIPO = Object.fromEntries(OPCOES.map((o) => [o.v, o.icone])) as Record<Escolha, LucideIcon>;
const NOME_ORIGEM = { app: "App", whatsapp: "WhatsApp", telegram: "Telegram" };

/** Análise por foto desligada por enquanto (lib/recursos.ts): a página volta para o início. */
export default function PaginaFoto() {
  const router = useRouter();
  const ativa = analiseFotoAtiva();
  useEffect(() => { if (!ativa) router.replace("/produtor"); }, [ativa, router]);
  return ativa ? <AnalisarFoto /> : null;
}

function AnalisarFoto() {
  const { sessao, propriedade, online } = useSessao();
  const [passo, setPasso] = useState<Passo>("inicio");
  const [tipo, setTipo] = useState<Escolha>("auto");
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [descricao, setDescricao] = useState("");
  const [atual, setAtual] = useState<AnaliseFoto | null>(null);
  const [salvo, setSalvo] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [historico, setHistorico] = useState<AnaliseFoto[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    if (!propriedade || !navigator.onLine) return;
    const { data, error } = await sb().from("analises_foto").select("*").eq("propriedade_id", propriedade.id).order("data", { ascending: false }).limit(20);
    if (error) return; // tabela ainda não criada: só não mostra o histórico
    const lista = (data ?? []) as AnaliseFoto[];
    setHistorico(lista);
    setUrls(await urlsAssinadas(lista.flatMap((a) => a.foto_urls.slice(0, 1))));
  }, [propriedade]);
  useEffect(() => { void carregar(); }, [carregar]);

  if (!propriedade) return <Aviso>Cadastre sua propriedade primeiro, no botão de ajustes lá em cima.</Aviso>;

  const previas = arquivos.map((a) => URL.createObjectURL(a));
  const fechar = () => { setPasso("inicio"); setArquivos([]); setDescricao(""); setErro(null); };

  async function analisar() {
    setErro(null);
    setPasso("analisando");
    try {
      const caminhos = await Promise.all(arquivos.map((a, i) => enviarFoto(sessao!.user.id, "analises", a, i))).catch((e) => {
        throw new Error(`Não consegui enviar as fotos. ${traduzirErro(e)}`);
      });
      const j = await postarApi<{ analise: AnaliseFoto; salvo: boolean }>("/api/foto", { fotos: caminhos, tipo, descricao: descricao.trim() || null });
      setAtual(j.analise);
      setSalvo(j.salvo);
      setPasso("resultado");
      void carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "A análise falhou. Tente de novo.");
      setPasso("fotos");
    }
  }

  const r = atual?.resultado ?? null;

  return (
    <div className="space-y-5">
      <Cabecalho
        titulo="Analisar foto"
        subtitulo="Vaca, úbere, ferida, carrapato, cocho, silagem ou pasto"
        voltar={passo === "inicio" ? "/produtor" : undefined}
        acao={passo === "fotos" || passo === "resultado" ? <button className="botao-icone" onClick={fechar} aria-label="Fechar"><X className="h-6 w-6" /></button> : undefined}
      />

      {passo === "inicio" && (
        <>
          {!online && <Aviso tipo="alerta">A análise precisa de internet. Tire as fotos agora e analise quando tiver sinal.</Aviso>}
          <section className="space-y-3">
            <h2 className="subtitulo">O que você quer olhar?</h2>
            <div className="grid grid-cols-2 gap-3">
              {OPCOES.map((o, i) => (
                <button key={o.v} type="button" disabled={!online} onClick={() => { setTipo(o.v); setPasso("fotos"); }}
                  className={`entrada flex min-h-24 flex-col items-start justify-between gap-2 rounded-3xl p-4 text-left font-bold ring-1 transition active:scale-[0.97] disabled:opacity-45 ${o.v === "auto" ? "col-span-2 min-h-20 flex-row items-center bg-gradient-to-br from-pasto-600 to-pasto-700 text-white ring-transparent shadow-[0_14px_30px_-14px_rgba(76,138,26,0.9)]" : "bg-white text-mata-900 ring-mata-900/10"}`}
                  style={cascata(i)}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${o.v === "auto" ? "bg-white/20" : "bg-pasto-50 text-pasto-700"}`}><o.icone className="h-6 w-6" /></span>
                  <span className={o.v === "auto" ? "flex-1 text-lg" : "text-base leading-tight"}>{o.r}</span>
                  {o.v === "auto" && <Camera className="h-6 w-6" />}
                </button>
              ))}
            </div>
          </section>

          <p className="flex items-center gap-2 rounded-2xl bg-creme-200/70 p-4 text-base text-mata-900/75">
            <MessageCircle className="h-5 w-5 shrink-0 text-pasto-700" /> Também dá para mandar a foto direto no Telegram ou WhatsApp do LacZap.
          </p>

          <h2 className="subtitulo pt-1">Análises anteriores</h2>
          {historico.length === 0 && <Vazio icone={ScanSearch} titulo="Nenhuma análise ainda" texto="Tire uma foto de algo que te preocupa na fazenda." />}
          <div className="space-y-3">
            {historico.map((a, i) => {
              const Icone = ICONE_TIPO[a.tipo] ?? ScanSearch;
              return (
                <details key={a.id} className="cartao entrada group p-4" style={cascata(i + 1)}>
                  <summary className="flex cursor-pointer items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-creme-200">
                      {urls[a.foto_urls[0]] ? <img src={urls[a.foto_urls[0]]} alt="" className="h-full w-full object-cover" /> : <Icone className="h-6 w-6 text-mata-800" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-extrabold">{NOME_TIPO_FOTO[a.tipo]}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-sm text-mata-900/55">
                        {a.resultado && <SeloSituacao r={a.resultado} />} {dataBR(a.data)} · {NOME_ORIGEM[a.origem]}
                      </p>
                    </div>
                    <ChevronDown className="h-5 w-5 text-mata-900/40 transition-transform duration-300 group-open:rotate-180" />
                  </summary>
                  <div className="mt-4 space-y-4 border-t border-creme-200 pt-4">
                    {a.descricao && <p className="rounded-2xl bg-creme-100 p-3 text-base italic">“{a.descricao}”</p>}
                    {a.resultado && <ResultadoTriagem r={a.resultado} />}
                  </div>
                </details>
              );
            })}
          </div>
        </>
      )}

      {passo === "fotos" && (
        <section className="cartao animate-subir space-y-5">
          <div>
            <p className="etiqueta bg-pasto-100 text-pasto-700">{tipo === "auto" ? "A IA descobre o que é" : NOME_TIPO_FOTO[tipo]}</p>
            <h2 className="subtitulo mt-2">Tire de 1 a 3 fotos</h2>
            <ul className="mt-3 space-y-2">
              {DICAS_FOTO[tipo].map((d) => (
                <li key={d} className="flex items-center gap-3 text-base text-mata-900/75"><Camera className="h-5 w-5 shrink-0 text-pasto-600" /> {d}</li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {previas.map((u, i) => (
              <div key={i} className="relative animate-crescer">
                <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded-2xl object-cover" />
                <button className="absolute top-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition active:scale-90" onClick={() => setArquivos(arquivos.filter((_, k) => k !== i))} aria-label="Remover foto">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            {arquivos.length < 3 && (
              <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-pasto-500 bg-pasto-50 text-pasto-700 transition active:scale-95">
                <ImagePlus className="h-8 w-8" strokeWidth={1.8} />
                <span className="text-sm font-bold">Tirar foto</span>
                <input type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) setArquivos([...arquivos, f]); e.target.value = ""; }} />
              </label>
            )}
          </div>
          {arquivos.length < 3 && (
            <label className="block cursor-pointer text-center font-bold text-pasto-700 underline underline-offset-4">
              Ou escolher da galeria
              <input type="file" accept="image/*" multiple className="hidden"
                onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length) setArquivos([...arquivos, ...fs].slice(0, 3)); e.target.value = ""; }} />
            </label>
          )}
          <label className="block">
            <span className="rotulo">Conte o que está acontecendo (opcional)</span>
            <textarea className="campo min-h-20 py-3" maxLength={500} placeholder="Ex.: a vaca Mimosa está dando menos leite e o teto da frente está duro"
              value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </label>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <button className="botao w-full" disabled={arquivos.length < 1 || !online} onClick={analisar}>
            {arquivos.length < 1 ? "Adicione uma foto" : <><ScanSearch className="h-5 w-5" /> Analisar</>}
          </button>
        </section>
      )}

      {passo === "analisando" && (
        <div className="cartao flex animate-surgir flex-col items-center gap-4 py-12 text-center">
          <div className="relative flex h-28 w-28 items-center justify-center">
            <span className="absolute inset-0 animate-spin rounded-full border-4 border-pasto-100 border-t-pasto-600" />
            <Simbolo className="h-16 animate-flutuar" />
          </div>
          <p className="subtitulo">Olhando a foto…</p>
          <p className="text-mata-900/55">{tipo === "auto" ? "Descobrindo o que é e o que fazer." : `Analisando: ${NOME_TIPO_FOTO[tipo].toLowerCase()}.`} Leva uns segundos.</p>
        </div>
      )}

      {passo === "resultado" && atual && r && (
        <section className="cartao animate-crescer space-y-5">
          <h2 className="subtitulo">Resultado</h2>
          {!salvo && <Aviso tipo="info">A análise não ficou no histórico (falta rodar supabase/analise-foto.sql no Supabase).</Aviso>}
          {!r.fotos_adequadas ? (
            <>
              <Aviso tipo="alerta">
                <p className="font-bold">A foto não deu para avaliar.</p>
                <p>{r.problema_fotos}</p>
              </Aviso>
              <button className="botao w-full" onClick={() => { setArquivos([]); setPasso("fotos"); }}><RotateCcw className="h-5 w-5" /> Tirar outra foto</button>
            </>
          ) : (
            <ResultadoTriagem r={r} />
          )}
          <div className="space-y-3">
            {r.fotos_adequadas && r.recomenda_tecnico && (
              <Aviso tipo="alerta">
                <p className="flex items-center gap-2 font-bold">
                  {quemChamar(r) === "veterinário" ? <Stethoscope className="h-5 w-5 shrink-0" /> : <Sprout className="h-5 w-5 shrink-0" />}
                  {quemChamar(r) === "veterinário" ? "Chame um veterinário" : "Chame um técnico"}{r.urgencia === "alta" ? " hoje" : ""}.
                </p>
                <p>A foto mostra indícios, não dá diagnóstico. Procure um profissional de confiança da sua região.</p>
              </Aviso>
            )}
            {r.tipo === "pasto" && (
              <Link href="/produtor/pastos" className="botao-sec w-full"><Sprout className="h-5 w-5" /> Fazer a triagem completa do pasto <ArrowRight className="h-5 w-5" /></Link>
            )}
            <Link href={`/produtor/assistente?pergunta=${encodeURIComponent(`Sobre a análise da foto (${NOME_TIPO_FOTO[r.tipo ?? "outro"]}): ${r.resumo} O que mais eu faço?`)}`} className="botao-sec w-full">
              <Send className="h-5 w-5" /> Perguntar ao assistente
            </Link>
            <button className="w-full py-3 font-bold text-mata-900/55" onClick={fechar}>Concluir</button>
          </div>
        </section>
      )}
    </div>
  );
}
