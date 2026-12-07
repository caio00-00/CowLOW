import { CalendarClock, Check, CircleX, Send } from "lucide-react";
import { NOME_STATUS, type StatusVisita as S } from "@/lib/tipos";

const COR: Record<S, string> = {
  solicitada: "bg-sky-100 text-sky-900",
  agendada: "bg-amber-100 text-amber-900",
  realizada: "bg-pasto-100 text-pasto-700",
  cancelada: "bg-creme-200 text-mata-900/60",
};
const ICONE = { solicitada: Send, agendada: CalendarClock, realizada: Check, cancelada: CircleX };

export function EtiquetaStatus({ s }: { s: S }) {
  const I = ICONE[s];
  return (
    <span className={`etiqueta ${COR[s]}`}>
      <I className="h-4 w-4" strokeWidth={2.5} aria-hidden /> {NOME_STATUS[s]}
    </span>
  );
}

/** Linha do tempo dos 4 estados (solicitada → agendada → realizada; cancelada à parte). */
export function LinhaDoTempo({ s }: { s: S }) {
  if (s === "cancelada")
    return (
      <p className="flex items-center gap-2 font-bold text-mata-900/60">
        <CircleX className="h-5 w-5" /> Pedido cancelado
      </p>
    );
  const etapas: S[] = ["solicitada", "agendada", "realizada"];
  const i = etapas.indexOf(s);
  return (
    <ol className="flex items-start" aria-label={`Situação: ${NOME_STATUS[s]}`}>
      {etapas.map((e, k) => {
        const feito = k < i || s === "realizada";
        const atual = k === i && s !== "realizada";
        return (
          <li key={e} className="relative flex flex-1 flex-col items-center gap-1.5 text-center">
            {k > 0 && (
              <span className="absolute top-4 right-1/2 -z-0 h-1 w-full -translate-y-1/2 rounded-full bg-creme-200">
                <span className={`block h-full rounded-full bg-pasto-600 transition-all duration-700 ${k <= i ? "w-full" : "w-0"}`} />
              </span>
            )}
            <span
              className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold transition-all duration-500 ${
                feito ? "bg-pasto-600 text-white" : atual ? "bg-white text-pasto-700 ring-[3px] ring-pasto-600" : "bg-creme-200 text-mata-900/40"
              }`}
            >
              {feito ? <Check className="h-4 w-4" strokeWidth={3} /> : k + 1}
            </span>
            <span className={`text-sm ${k <= i ? "font-bold text-mata-900" : "text-mata-900/45"}`}>{NOME_STATUS[e]}</span>
          </li>
        );
      })}
    </ol>
  );
}
