"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight, Beef, Camera, ChevronLeft, Clock, Coins, ChevronRight, CircleAlert, CircleCheck, House, Lightbulb, Milk, Mic, Tag, TrendingDown, TrendingUp, Wheat,
} from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Selo, cascata } from "@/components/ui";
import { ICONE_CATEGORIA } from "@/components/icones";
import { doMes, numero, porAnimal, reais, resumir, semanas } from "@/lib/calculos";
import { NOME_CATEGORIA, type Categoria } from "@/lib/tipos";
import { analiseFotoAtiva } from "@/lib/recursos";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default function Inicio() {
  const { perfil, propriedade, propriedades, lotes, lancamentos, escolherPropriedade } = useSessao();
  const hoje = new Date();
  const [desloc, setDesloc] = useState(0);
  const ref = new Date(hoje.getFullYear(), hoje.getMonth() - desloc, 1);
  const ano = ref.getFullYear();
  const mes = ref.getMonth() + 1;
  const primeiroNome = perfil?.nome?.split(" ")[0] || "produtor";

  const precoRef = propriedade?.preco_leite_referencia ? Number(propriedade.preco_leite_referencia) : null;
  const r = useMemo(() => resumir(doMes(lancamentos, ano, mes), precoRef), [lancamentos, ano, mes, precoRef]);
  const animal = useMemo(() => porAnimal(doMes(lancamentos, ano, mes), lotes, precoRef), [lancamentos, lotes, ano, mes, precoRef]);
  const sems = useMemo(() => semanas(lancamentos, precoRef).slice(0, 6), [lancamentos, precoRef]);
  const semanasPrejuizo = sems.slice(0, 5).filter((s) => s.prejuizo);

  if (!propriedade)
    return (
      <div className="space-y-5">
        <div className="entrada">
          <p className="text-lg text-mata-900/60">Olá, {primeiroNome}</p>
          <h1 className="titulo">Vamos começar</h1>
        </div>
        <div className="cartao entrada flex flex-col items-center gap-4 py-8 text-center" style={cascata(1)}>
          <Selo icone={House} tamanho="lg" />
          <div>
            <p className="subtitulo">Cadastre sua propriedade</p>
            <p className="text-base text-mata-900/60">Leva menos de 3 minutos. Depois é só falar os gastos e o leite.</p>
          </div>
          <Link href="/produtor/propriedade" className="botao w-full">
            Cadastrar propriedade <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    );

  const prejuizoMes = r.lucroPorLitro !== null && r.lucroPorLitro < 0;
  const maxCat = Math.max(1, ...Object.values(r.porCategoria));

  return (
    <div className="space-y-5">
      <div className="entrada">
        <p className="text-lg text-mata-900/60">Olá, {primeiroNome}</p>
        {propriedades.length > 1 ? (
          <select className="-ml-1 max-w-full rounded-xl bg-transparent px-1 text-[1.65rem] font-extrabold text-mata-900 focus:ring-4 focus:ring-pasto-600/15 focus:outline-none" value={propriedade.id} onChange={(e) => escolherPropriedade(e.target.value)} aria-label="Escolher propriedade">
            {propriedades.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        ) : (
          <h1 className="titulo">{propriedade.nome}</h1>
        )}
      </div>

      {/* seletor de mês */}
      <div className="entrada flex items-center justify-between rounded-2xl bg-white p-1 ring-1 ring-mata-900/5" style={cascata(1)}>
        <button className="botao-icone ring-0" onClick={() => setDesloc(desloc + 1)} aria-label="Mês anterior">
          <ChevronLeft className="h-6 w-6" strokeWidth={2.4} />
        </button>
        <span key={`${ano}-${mes}`} className="animate-surgir font-extrabold"><span className="capitalize">{MESES[mes - 1]}</span> de {ano}</span>
        <button className="botao-icone ring-0 disabled:opacity-25" onClick={() => setDesloc(Math.max(0, desloc - 1))} disabled={desloc === 0} aria-label="Próximo mês">
          <ChevronRight className="h-6 w-6" strokeWidth={2.4} />
        </button>
      </div>

      {/* destaque: custo do litro */}
      <section
        className={`entrada relative overflow-hidden rounded-[2rem] p-6 text-white shadow-[0_18px_40px_-18px_rgba(15,36,22,0.7)] ${prejuizoMes ? "bg-gradient-to-br from-red-800 to-red-950" : "bg-gradient-to-br from-mata-700 via-mata-800 to-mata-950"}`}
        style={cascata(2)}
      >
        <svg className="pointer-events-none absolute -right-8 -bottom-6 h-40 w-40 text-white/[0.06]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M12 2.5c3.5 4.2 7 8.3 7 12a7 7 0 0 1-14 0c0-3.7 3.5-7.8 7-12Z" />
        </svg>
        <p className="text-base font-semibold text-white/70">Custo de cada litro de leite</p>
        <p key={`${ano}-${mes}-c`} className="num mt-1 animate-crescer text-[3.25rem] leading-none font-extrabold tracking-tight">{reais(r.custoPorLitro)}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className={`etiqueta ${prejuizoMes ? "bg-white/15 text-white" : "bg-pasto-400/25 text-pasto-100"}`}>
            {prejuizoMes ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
            Lucro {reais(r.lucroPorLitro)} / L
          </span>
          <span className="etiqueta bg-white/10 text-white/85">
            <Tag className="h-4 w-4" /> Preço {reais(r.precoMedio)}{r.precoUsadoEhReferencia ? " (ref.)" : ""}
          </span>
        </div>
        {r.litrosProduzidos === 0 && <p className="mt-4 text-base text-white/75">Registre o leite tirado para calcular o custo por litro.</p>}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="cartao entrada space-y-2 p-4" style={cascata(3)}>
          <Selo icone={Wheat} cor="terra" tamanho="sm" />
          <p className="text-sm font-semibold text-mata-900/60">Ração + volumoso por litro</p>
          <p className="num text-2xl font-extrabold text-terra-700">{reais(r.custoAlimentacaoPorLitro)}</p>
        </div>
        <div className="cartao entrada space-y-2 p-4" style={cascata(4)}>
          <Selo icone={Milk} cor="ceu" tamanho="sm" />
          <p className="text-sm font-semibold text-mata-900/60">Leite no mês</p>
          <p className="num text-2xl font-extrabold">{numero(r.litrosProduzidos)} L</p>
        </div>
      </div>

      <section className="cartao entrada" style={cascata(4)}>
        <div className="mb-3 flex items-center gap-3">
          <Selo icone={Beef} cor="terra" tamanho="sm" />
          <div className="min-w-0 flex-1">
            <h2 className="subtitulo">Por animal no mês</h2>
            {animal.totalAnimais > 0 && (
              <p className="text-sm text-mata-900/55">
                {animal.totalAnimais} animais{animal.lactacaoEstimada ? "" : `, ${animal.vacasLactacao} em lactação`}
              </p>
            )}
          </div>
        </div>
        {animal.totalAnimais === 0 ? (
          <div className="space-y-3">
            <p className="text-base text-mata-900/60">Cadastre quantos animais você tem para ver o custo e o leite de cada vaca.</p>
            <Link href="/produtor/propriedade" className="botao-sec w-full">Cadastrar rebanho <ArrowRight className="h-5 w-5" /></Link>
          </div>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-4">
              <div>
                <dt className="text-sm font-semibold text-mata-900/60">Leite por vaca</dt>
                <dd className="num text-xl font-extrabold">{animal.litrosPorVacaDia === null ? "—" : `${numero(animal.litrosPorVacaDia, 1)} L/dia`}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-mata-900/60">Leite vale por vaca</dt>
                <dd className="num text-xl font-extrabold text-pasto-700">{reais(animal.receitaPorVaca, 0)}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-mata-900/60">Gasto por animal</dt>
                <dd className="num text-xl font-extrabold">{reais(animal.custoPorAnimal, 0)}</dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-mata-900/60">Comida por animal</dt>
                <dd className="num text-xl font-extrabold text-terra-700">{reais(animal.custoAlimentacaoPorAnimal, 0)}</dd>
              </div>
            </dl>
            {animal.saldoPorVaca !== null && (
              <p className={`mt-4 flex items-center gap-2 rounded-2xl p-3 text-base font-bold ${animal.saldoPorVaca < 0 ? "bg-red-50 text-red-800" : "bg-pasto-100 text-pasto-700"}`}>
                <Coins className="h-5 w-5 shrink-0" />
                <span>
                  {animal.saldoPorVaca < 0 ? "Cada vaca deu prejuízo de " : "Cada vaca deixou "}
                  <span className="num">{reais(Math.abs(animal.saldoPorVaca), 0)}</span>
                  {animal.saldoPorVaca < 0 ? " no mês" : " de sobra no mês"}
                </span>
              </p>
            )}
            {animal.consumo.length > 0 && (
              <ul className="mt-3 space-y-1 text-base text-mata-900/70">
                {animal.consumo.map((c) => (
                  <li key={`${c.categoria}-${c.unidade}`}>
                    {NOME_CATEGORIA[c.categoria].split(" (")[0]}: <b className="num">{numero(c.porAnimal, 1)} {c.unidade}{c.porAnimal >= 2 && !c.unidade.endsWith("s") ? "s" : ""}</b> por animal
                    <span className="num text-mata-900/45"> ({numero(c.quantidade, 1)} no mês)</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-sm text-mata-900/50">
              Leite e valor do leite contam {animal.lactacaoEstimada ? "o rebanho todo (cadastre um lote \"Vacas em lactação\")" : "só as vacas em lactação"}. Gastos e comida dividem por todos os animais.
            </p>
          </>
        )}
      </section>

      {semanasPrejuizo.length > 0 && (
        <Aviso tipo="erro">
          <p className="font-extrabold">Prejuízo em {semanasPrejuizo.length === 1 ? "uma semana" : `${semanasPrejuizo.length} semanas`}</p>
          {semanasPrejuizo.map((s) => (
            <p key={s.inicio}>
              Semana de {s.inicio.slice(8, 10)}/{s.inicio.slice(5, 7)}: custo {reais(s.resumo.custoPorLitro)} por litro, acima do preço {reais(s.resumo.precoMedio)}.
            </p>
          ))}
          <p className="mt-2">
            A alimentação costuma ser o maior gasto. <Link className="font-bold underline" href="/produtor/assistente">Pergunte ao assistente</Link> ou{" "}
            <Link className="font-bold underline" href="/produtor/pastos">faça a triagem do pasto</Link>.
          </p>
        </Aviso>
      )}
      {r.gastos > 0 && r.gastosAlimentacao / r.gastos > 0.6 && (
        <div className="entrada flex gap-3 rounded-2xl bg-terra-100 p-4 text-terra-700" style={cascata(5)}>
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="text-base">
            A alimentação é <b>{Math.round((r.gastosAlimentacao / r.gastos) * 100)}%</b> dos gastos do mês. Um pasto melhor pode baixar a ração.
          </p>
        </div>
      )}

      <Link href="/produtor/registrar" className="botao entrada min-h-[4.5rem] w-full text-xl" style={cascata(5)}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20"><Mic className="h-6 w-6" /></span>
        Falar um registro
      </Link>

      {analiseFotoAtiva() && (
        <Link href="/produtor/foto" className="botao-escuro entrada min-h-[4.5rem] w-full text-xl" style={cascata(5)}>
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15"><Camera className="h-6 w-6" /></span>
          Analisar uma foto
        </Link>
      )}

      {r.gastos > 0 && (
        <section className="cartao entrada" style={cascata(6)}>
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="subtitulo">Para onde foi o dinheiro</h2>
            <span className="num font-extrabold text-mata-900/60">{reais(r.gastos, 0)}</span>
          </div>
          <ul className="space-y-4">
            {(Object.entries(r.porCategoria) as [Categoria, number][])
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([c, v], k) => {
                const alim = c === "racao" || c === "volumoso";
                return (
                  <li key={c} className="flex items-center gap-3">
                    <Selo icone={ICONE_CATEGORIA[c]} cor={alim ? "terra" : "pasto"} tamanho="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between text-base">
                        <span className="font-semibold">{NOME_CATEGORIA[c].split(" (")[0]}</span>
                        <span className="num font-extrabold">{reais(v, 0)}</span>
                      </div>
                      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-creme-200">
                        <div
                          className={`h-full origin-left animate-[crescerBarra_0.9s_cubic-bezier(0.22,1,0.36,1)_both] rounded-full ${alim ? "bg-terra-500" : "bg-pasto-600"}`}
                          style={{ width: `${(v / maxCat) * 100}%`, animationDelay: `${200 + k * 80}ms` }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
          </ul>
        </section>
      )}

      {sems.length > 0 && (
        <section className="cartao entrada" style={cascata(7)}>
          <h2 className="subtitulo mb-3">Semanas</h2>
          <ul className="divide-y divide-creme-200">
            {sems.map((s) => {
              const sem = s.resumo.custoPorLitro === null;
              return (
                <li key={s.inicio} className="flex items-center gap-3 py-3">
                  {s.emAndamento ? (
                    <Clock className="h-6 w-6 shrink-0 text-mata-900/35" aria-label="Semana em andamento" />
                  ) : s.prejuizo ? (
                    <CircleAlert className="h-6 w-6 shrink-0 text-red-600" aria-label="Prejuízo" />
                  ) : sem ? (
                    <span className="h-6 w-6 shrink-0 rounded-full border-2 border-dashed border-creme-300" aria-hidden />
                  ) : (
                    <CircleCheck className="h-6 w-6 shrink-0 text-pasto-600" aria-label="Lucro" />
                  )}
                  <span className="flex-1 font-bold">
                    Semana de {s.inicio.slice(8, 10)}/{s.inicio.slice(5, 7)}
                    {s.emAndamento && <span className="block text-sm font-semibold text-mata-900/45">em andamento</span>}
                  </span>
                  <span className="text-right">
                    <span className={`num block font-extrabold ${s.prejuizo ? "text-red-700" : s.emAndamento ? "text-mata-900/50" : ""}`}>{reais(s.resumo.custoPorLitro)}</span>
                    <span className="num block text-sm text-mata-900/50">preço {reais(s.resumo.precoMedio)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
