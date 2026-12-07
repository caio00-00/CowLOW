import { FlaskConical, Gauge, ListChecks, ScanSearch, UserRoundCheck } from "lucide-react";
import { AVISO_LABORATORIO, type ResultadoTriagem as R } from "@/lib/tipos";

const COR_CONF = { baixa: "bg-red-100 text-red-800", media: "bg-amber-100 text-amber-900", alta: "bg-pasto-100 text-pasto-700" };
const NOME_CONF = { baixa: "Baixa", media: "Média", alta: "Alta" };
const NIVEL = { baixa: 1, media: 2, alta: 3 };

export function ResultadoTriagem({ r }: { r: R }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`etiqueta ${COR_CONF[r.confianca]}`}>
          <Gauge className="h-4 w-4" strokeWidth={2.5} /> Confiança {NOME_CONF[r.confianca].toLowerCase()}
          <span className="ml-1 flex gap-0.5" aria-hidden>
            {[1, 2, 3].map((n) => <span key={n} className={`h-2 w-2 rounded-full ${n <= NIVEL[r.confianca] ? "bg-current" : "bg-current/25"}`} />)}
          </span>
        </span>
        {r.recomenda_tecnico && (
          <span className={`etiqueta ${r.urgencia === "alta" ? "bg-red-100 text-red-800" : "bg-terra-100 text-terra-700"}`}>
            <UserRoundCheck className="h-4 w-4" strokeWidth={2.5} /> Recomenda técnico{r.urgencia === "alta" ? " (urgente)" : ""}
          </span>
        )}
      </div>
      <p className="text-lg leading-relaxed font-semibold">{r.resumo}</p>
      {r.indicios.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-2 font-extrabold">
            <ScanSearch className="h-5 w-5 text-pasto-600" /> O que a foto e as respostas indicam
          </h4>
          <ul className="space-y-2">
            {r.indicios.map((i, k) => (
              <li key={k} className="entrada rounded-2xl bg-creme-100 p-4" style={{ "--i": k } as React.CSSProperties}>
                <p className="font-bold">{i.titulo}</p>
                <p className="text-base text-mata-900/75">{i.explicacao}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-sm text-mata-900/60">Por que essa confiança: {r.motivo_confianca}</p>
      {r.proximos_passos.length > 0 && (
        <div>
          <h4 className="mb-2 flex items-center gap-2 font-extrabold">
            <ListChecks className="h-5 w-5 text-pasto-600" /> Próximos passos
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
      <p className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-base font-semibold text-amber-950 ring-1 ring-amber-200">
        <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" /> {AVISO_LABORATORIO}
      </p>
    </div>
  );
}
