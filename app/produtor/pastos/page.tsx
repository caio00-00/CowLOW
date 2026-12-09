"use client";
import { traduzirErro } from "@/lib/erros";
import Link from "next/link";
import { useState } from "react";
import { Camera, ChevronRight, Plus, Sprout } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Selo, Vazio, cascata } from "@/components/ui";
import { sb } from "@/lib/supabase";
import { baixarDados } from "@/lib/sync";

export default function Pastos() {
  const { sessao, propriedade, pastos, online } = useSessao();
  const [novo, setNovo] = useState({ nome: "", tipo_capim: "", area_ha: "" });
  const [abrir, setAbrir] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (!propriedade) return <Aviso>Cadastre sua propriedade primeiro, no botão de ajustes lá em cima.</Aviso>;

  async function adicionar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    const { error } = await sb().from("pastos").insert({
      propriedade_id: propriedade!.id, nome: novo.nome.trim(), tipo_capim: novo.tipo_capim.trim() || null,
      area_ha: novo.area_ha ? Number(novo.area_ha.replace(",", ".")) : null,
    });
    setSalvando(false);
    if (error) return setErro(traduzirErro(error));
    await baixarDados(sessao!.user.id);
    setNovo({ nome: "", tipo_capim: "", area_ha: "" });
    setAbrir(false);
  }

  return (
    <div className="space-y-5">
      <Cabecalho titulo="Pastos" subtitulo={`${pastos.length} pasto${pastos.length === 1 ? "" : "s"} cadastrado${pastos.length === 1 ? "" : "s"}`} />

      <div className="entrada flex items-center gap-4 rounded-3xl bg-gradient-to-br from-pasto-600 to-pasto-700 p-5 text-white shadow-[0_14px_30px_-14px_rgba(76,138,26,0.9)]">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15"><Camera className="h-7 w-7" /></span>
        <p className="text-base leading-snug">Escolha um pasto para fazer a <b>triagem por foto</b>. Ela mostra sinais de problema e diz quando chamar um técnico.</p>
      </div>

      <ul className="space-y-3">
        {pastos.map((p, i) => (
          <li key={p.id} className="entrada" style={cascata(i + 1)}>
            <Link href={`/produtor/pastos/${p.id}`} className="cartao group flex items-center gap-4 p-4 transition active:scale-[0.98]">
              <Selo icone={Sprout} tamanho="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xl font-extrabold">{p.nome}</p>
                <p className="text-base text-mata-900/55">{[p.tipo_capim, p.area_ha ? `${p.area_ha} ha` : null].filter(Boolean).join(" · ") || "Sem detalhes"}</p>
              </div>
              <ChevronRight className="h-6 w-6 text-mata-900/30 transition group-hover:translate-x-1 group-hover:text-pasto-600" />
            </Link>
          </li>
        ))}
      </ul>
      {pastos.length === 0 && !abrir && <Vazio icone={Sprout} titulo="Nenhum pasto cadastrado" texto="Adicione seus pastos para acompanhar e fazer a triagem por foto." />}

      {abrir ? (
        <form onSubmit={adicionar} className="cartao animate-crescer space-y-3">
          <h2 className="subtitulo">Novo pasto</h2>
          <input className="campo" required placeholder="Nome do pasto" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} autoFocus />
          <div className="grid grid-cols-2 gap-3">
            <input className="campo" placeholder="Capim" value={novo.tipo_capim} onChange={(e) => setNovo({ ...novo, tipo_capim: e.target.value })} />
            <input className="campo" inputMode="decimal" placeholder="Área (ha)" value={novo.area_ha} onChange={(e) => setNovo({ ...novo, area_ha: e.target.value })} />
          </div>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="botao-sec" onClick={() => setAbrir(false)}>Cancelar</button>
            <button className="botao" disabled={!online || salvando}>Salvar</button>
          </div>
        </form>
      ) : (
        <button className="botao-sec w-full border-2 border-dashed border-creme-300 ring-0" onClick={() => setAbrir(true)} disabled={!online}>
          <Plus className="h-5 w-5" strokeWidth={2.6} /> Adicionar pasto
        </button>
      )}
    </div>
  );
}
