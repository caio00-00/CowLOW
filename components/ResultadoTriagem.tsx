import {
  CircleCheck, Coins, FlaskConical, Gauge, ListChecks, OctagonAlert, ScanSearch, Siren, Stethoscope, TriangleAlert, UserRoundCheck,
} from "lucide-react";
import { AVISO_LABORATORIO, NOME_TIPO_FOTO, type Gravidade, type ResultadoTriagem as R, type Situacao } from "@/lib/tipos";
import { NOME_SITUACAO, numeroBR, quemChamar, situacaoPorNota } from "@/lib/analise";

const COR_CONF = { baixa: "bg-red-100 text-red-800", media: "bg-amber-100 text-amber-900", alta: "bg-pasto-100 text-pasto-700" };
const NOME_CONF = { baixa: "Baixa", media: "Média", alta: "Alta" };
const NIVEL = { baixa: 1, media: 2, alta: 3 };

const ESTILO_SITUACAO: Record<Situacao, { fundo: string; texto: string; barra: string; Icone: typeof CircleCheck }> = {
  bom: { fundo: "bg-pasto-50 ring-pasto-200", texto: "text-pasto-700", barra: "bg-pasto-500", Icone: CircleCheck },
  atencao: { fundo: "bg-amber-50 ring-amber-200", texto: "text-amber-800", barra: "bg-amber-500", Icone: TriangleAlert },
  problema: { fundo: "bg-red-50 ring-red-200", texto: "text-red-800", barra: "bg-red-500", Icone: OctagonAlert },
};
const COR_GRAVIDADE: Record<Gravidade, string> = { leve: "border-pasto-400", moderada: "border-amber-500", grave: "border-red-500" };
const ROTULO_GRAVIDADE: Record<Gravidade, string> = { leve: "observar", moderada: "esta semana", grave: "hoje" };
const ETIQUETA_GRAVIDADE: Record<Gravidade, string> = { leve: "bg-pasto-100 text-pasto-700", moderada: "bg-amber-100 text-amber-900", grave: "bg-red-100 text-red-800" };

/** Etiqueta pequena do semáforo, para listas de histórico. */
export function SeloSituacao({ r }: { r: R }) {
  const s = situacaoDe(r);
  const e = ESTILO_SITUACAO[s];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-extrabold ring-1 ${e.fundo} ${e.texto}`}>
      <e.Icone className="h-3.5 w-3.5" strokeWidth={2.6} /> {NOME_SITUACAO[s]}
      {typeof r.nota === "number" && <> · {r.nota}</>}
    </span>
  );
}

/** Triagens antigas não têm situação: deduz pela urgência. */
export function situacaoDe(r: R): Situacao {
  if (r.situacao) return r.situacao;
  if (typeof r.nota === "number") return situacaoPorNota(r.nota);
  return r.urgencia === "alta" ? "problema" : r.recomenda_tecnico ? "atencao" : "bom";
}

export function ResultadoTriagem({ r, anterior }: { r: R; /** nota da triagem anterior do mesmo pasto, para mostrar a evolução */ anterior?: number | null }) {
  const s = situacaoDe(r);
  const e = ESTILO_SITUACAO[s];
  const profissional = quemChamar(r);
  const diferenca = typeof r.nota === "number" && typeof anterior === "number" ? r.nota - anterior : null;
  return (
    <div className="space-y-4">
      {/* semáforo + medida principal */}
      <div className={`entrada rounded-3xl p-4 ring-1 ${e.fundo}`}>
        <div className="flex items-start gap-3">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white ${e.texto}`}>
            <e.Icone className="h-7 w-7" strokeWidth={2.4} />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-extrabold tracking-wide uppercase ${e.texto}`}>
              {NOME_SITUACAO[s]}{r.tipo ? ` · ${NOME_TIPO_FOTO[r.tipo]}` : ""}
            </p>
            <p className="mt-0.5 text-lg leading-snug font-bold text-mata-900">{r.resumo}</p>
          </div>
        </div>
        {typeof r.nota === "number" && (
          <div className="mt-4">
            <div className="flex items-end justify-between">
              <p className="font-bold text-mata-900/70">Nota do pasto</p>
              <p className="text-mata-900">
                <span className="text-3xl font-extrabold">{r.nota}</span>
                <span className="font-bold text-mata-900/50">/100</span>
                {diferenca !== null && diferenca !== 0 && (
                  <span className={`ml-2 text-sm font-extrabold ${diferenca > 0 ? "text-pasto-700" : "text-red-700"}`}>
                    {diferenca > 0 ? "▲" : "▼"} {Math.abs(diferenca)} desde a última
                  </span>
                )}
              </p>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white">
              <div className={`h-full rounded-full ${e.barra} transition-all duration-700`} style={{ width: `${Math.max(4, r.nota)}%` }} />
            </div>
          </div>
        )}
        {r.escore && (
          <div className="mt-4">
            <div className="flex items-end justify-between">
              <p className="font-bold text-mata-900/70">{r.escore.rotulo}</p>
              <p><span className="text-3xl font-extrabold">{numeroBR(r.escore.valor)}</span><span className="font-bold text-mata-900/50"> de {r.escore.maximo}</span></p>
            </div>
            <div className="mt-1.5 flex gap-1">
              {Array.from({ length: r.escore.maximo }, (_, k) => (
                <div key={k} className="h-3 flex-1 overflow-hidden rounded-full bg-white">
                  <div className={`h-full ${e.barra}`} style={{ width: `${Math.min(1, Math.max(0, r.escore!.valor - k)) * 100}%` }} />
                </div>
              ))}
            </div>
            <p className="mt-1 flex justify-between text-xs font-bold text-mata-900/45"><span>magra</span><span>ideal 3 a 3,5</span><span>gorda</span></p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className={`etiqueta ${COR_CONF[r.confianca]}`}>
          <Gauge className="h-4 w-4" strokeWidth={2.5} /> Confiança {NOME_CONF[r.confianca].toLowerCase()}
          <span className="ml-1 flex gap-0.5" aria-hidden>
            {[1, 2, 3].map((n) => <span key={n} className={`h-2 w-2 rounded-full ${n <= NIVEL[r.confianca] ? "bg-current" : "bg-current/25"}`} />)}
          </span>
        </span>
        {r.recomenda_tecnico && (
          <span className={`etiqueta ${r.urgencia === "alta" ? "bg-red-100 text-red-800" : "bg-terra-100 text-terra-700"}`}>
            {profissional === "veterinário" ? <Stethoscope className="h-4 w-4" strokeWidth={2.5} /> : <UserRoundCheck className="h-4 w-4" strokeWidth={2.5} />}
            Chamar {profissional}{r.urgencia === "alta" ? " hoje" : ""}
          </span>
        )}
      </div>

      {r.indicios.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-2 font-extrabold">
            <ScanSearch className="h-5 w-5 text-pasto-600" /> O que a foto mostra
          </h4>
          <ul className="space-y-2">
            {r.indicios.map((i, k) => (
              <li key={k} className={`entrada rounded-2xl border-l-4 bg-creme-100 p-4 ${i.gravidade ? COR_GRAVIDADE[i.gravidade] : "border-creme-300"}`} style={{ "--i": k } as React.CSSProperties}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">{i.titulo}</p>
                  {i.gravidade && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${ETIQUETA_GRAVIDADE[i.gravidade]}`}>{ROTULO_GRAVIDADE[i.gravidade]}</span>}
                </div>
                <p className="text-base text-mata-900/75">{i.explicacao}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.proximos_passos.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-2 font-extrabold">
            <ListChecks className="h-5 w-5 text-pasto-600" /> Faça agora
          </h4>
          <ol className="space-y-2">
            {r.proximos_passos.map((p, k) => (
              <li key={k} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pasto-600 text-sm font-extrabold text-white">{k + 1}</span>
                <span className="pt-0.5">{p}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {r.sinais_alerta && r.sinais_alerta.length > 0 && (
        <div className="rounded-2xl bg-red-50 p-4 ring-1 ring-red-200">
          <h4 className="mb-1.5 flex items-center gap-2 font-extrabold text-red-800">
            <Siren className="h-5 w-5" /> Chame o {profissional} na hora se
          </h4>
          <ul className="list-disc space-y-1 pl-6 text-red-950">
            {r.sinais_alerta.map((a, k) => <li key={k}>{a}</li>)}
          </ul>
        </div>
      )}

      {r.impacto && (
        <p className="flex gap-3 rounded-2xl bg-creme-100 p-4 text-base font-semibold text-mata-900/80">
          <Coins className="mt-0.5 h-5 w-5 shrink-0 text-terra-500" /> {r.impacto}
        </p>
      )}

      <p className="text-sm text-mata-900/60">Por que essa confiança: {r.motivo_confianca}</p>
      <p className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-base font-semibold text-amber-950 ring-1 ring-amber-200">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" /> {r.aviso || AVISO_LABORATORIO}
      </p>
    </div>
  );
}
