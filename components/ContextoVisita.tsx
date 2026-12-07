"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ImageOff } from "lucide-react";
import { sb } from "@/lib/supabase";
import { urlsAssinadas } from "@/lib/fotos";
import { reais, resumir } from "@/lib/calculos";
import { ResultadoTriagem } from "./ResultadoTriagem";
import { PERGUNTAS_TRIAGEM } from "@/lib/perguntas";
import type { Lancamento, Triagem } from "@/lib/tipos";

/** Fotos, triagem e números do produtor para o técnico (ou admin) entender o pedido. */
export function ContextoVisita({ propriedadeId, pastoId, triagemId }: { propriedadeId: string; pastoId: string | null; triagemId: string | null }) {
  const [triagem, setTriagem] = useState<Triagem | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [numeros, setNumeros] = useState<ReturnType<typeof resumir> | null>(null);

  useEffect(() => {
    (async () => {
      let t: Triagem | null = null;
      if (triagemId) t = ((await sb().from("triagens").select("*").eq("id", triagemId).maybeSingle()).data as Triagem) ?? null;
      else if (pastoId) t = ((await sb().from("triagens").select("*").eq("pasto_id", pastoId).order("data", { ascending: false }).limit(1)).data?.[0] as Triagem) ?? null;
      setTriagem(t);
      if (t) setUrls(await urlsAssinadas(t.foto_urls));
      const desde = new Date();
      desde.setDate(desde.getDate() - 30);
      const { data: ls } = await sb().from("lancamentos").select("tipo,categoria,valor,litros,data").eq("propriedade_id", propriedadeId).gte("data", desde.toISOString().slice(0, 10));
      const { data: prop } = await sb().from("propriedades").select("preco_leite_referencia").eq("id", propriedadeId).maybeSingle();
      setNumeros(resumir(((ls ?? []) as Lancamento[]).map((l) => ({ ...l, valor: l.valor === null ? null : Number(l.valor), litros: l.litros === null ? null : Number(l.litros) })), prop?.preco_leite_referencia ? Number(prop.preco_leite_referencia) : null));
    })();
  }, [propriedadeId, pastoId, triagemId]);

  return (
    <div className="space-y-3">
      {numeros ? (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Custo/L (30d)", reais(numeros.custoPorLitro)],
            ["Ração+vol./L", reais(numeros.custoAlimentacaoPorLitro)],
            ["Preço/L", reais(numeros.precoMedio)],
          ].map(([r, v]) => (
            <div key={r} className="rounded-2xl bg-creme-100 p-3">
              <p className="text-xs font-bold tracking-wide text-mata-900/55 uppercase">{r}</p>
              <p className="num text-lg font-extrabold">{v}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="esqueleto h-20" />
      )}
      {triagem ? (
        <details className="group rounded-2xl bg-creme-100 p-4" open>
          <summary className="flex cursor-pointer items-center justify-between font-bold">
            Triagem por foto de {new Date(triagem.data).toLocaleDateString("pt-BR")}
            <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {triagem.foto_urls.map((f) => urls[f] && (
              <a key={f} href={urls[f]} target="_blank" rel="noreferrer" className="shrink-0">
                <img src={urls[f]} alt="Foto do pasto" className="h-28 w-28 rounded-2xl object-cover transition hover:scale-[1.03]" />
              </a>
            ))}
          </div>
          <ul className="mt-3 space-y-1 text-sm text-mata-900/75">
            {PERGUNTAS_TRIAGEM.filter((q) => triagem.respostas[q.id]).map((q) => (
              <li key={q.id}>{q.texto} <b className="text-mata-900">{triagem.respostas[q.id]}</b></li>
            ))}
          </ul>
          {triagem.resultado && <div className="mt-4"><ResultadoTriagem r={triagem.resultado} /></div>}
        </details>
      ) : (
        <p className="flex items-center gap-2 text-sm text-mata-900/55"><ImageOff className="h-4 w-4" /> Sem triagem por foto para este pedido.</p>
      )}
    </div>
  );
}
