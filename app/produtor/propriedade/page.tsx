"use client";
import { traduzirErro } from "@/lib/erros";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Beef, ChevronRight, House, LoaderCircle, LocateFixed, LogOut, MapPin, Plus, Sprout, Trash2, UserRound } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { ConectarWhatsApp } from "@/components/ConectarWhatsApp";
import { ConectarTelegram } from "@/components/ConectarTelegram";
import { Aviso, Cabecalho, Selo, cascata } from "@/components/ui";
import { cabecalhoAuth, sb } from "@/lib/supabase";
import { baixarDados } from "@/lib/sync";
import { limparLocal } from "@/lib/local";

const CATEGORIAS_LOTE = ["Vacas em lactação", "Vacas secas", "Novilhas", "Bezerras", "Touro"];

function TituloSecao({ icone, cor, children }: { icone: typeof House; cor?: "pasto" | "terra" | "creme"; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-extrabold">
      <Selo icone={icone} cor={cor} tamanho="sm" /> {children}
    </h2>
  );
}

export default function PropriedadePage() {
  const { sessao, perfil, propriedade, lotes, pastos, online, pendentes, sair, recarregarPerfil } = useSessao();
  const router = useRouter();
  const novo = !propriedade;
  const [f, setF] = useState({ nome: "", municipio: "", area_ha: "", preco: "", latitude: "", longitude: "" });
  const [lote, setLote] = useState({ nome: "Vacas em lactação", qtd: "" });
  const [pasto, setPasto] = useState({ nome: "", area_ha: "", tipo_capim: "" });
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; t: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [localizando, setLocalizando] = useState(false);
  const [perfilF, setPerfilF] = useState({ nome: "", telefone: "" });

  useEffect(() => {
    if (propriedade)
      setF({
        nome: propriedade.nome, municipio: propriedade.municipio ?? "", area_ha: propriedade.area_ha?.toString() ?? "",
        preco: propriedade.preco_leite_referencia?.toString() ?? "", latitude: propriedade.latitude?.toString() ?? "", longitude: propriedade.longitude?.toString() ?? "",
      });
  }, [propriedade]);
  useEffect(() => {
    if (perfil) setPerfilF({ nome: perfil.nome, telefone: perfil.telefone ?? "" });
  }, [perfil]);

  const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
  const uid = sessao!.user.id;

  async function executar(acao: () => PromiseLike<{ error: { message: string } | null }>, ok: string) {
    if (!online) return setMsg({ tipo: "erro", t: "Cadastro precisa de internet. Tente quando tiver sinal." });
    setOcupado(true);
    setMsg(null);
    const { error } = await acao();
    if (error) setMsg({ tipo: "erro", t: traduzirErro(error) });
    else {
      await baixarDados(uid);
      setMsg({ tipo: "ok", t: ok });
    }
    setOcupado(false);
    return !error;
  }

  async function salvarPropriedade(e: React.FormEvent) {
    e.preventDefault();
    const dados = {
      nome: f.nome.trim(), municipio: f.municipio.trim() || null, area_ha: n(f.area_ha),
      preco_leite_referencia: n(f.preco), latitude: n(f.latitude), longitude: n(f.longitude),
    };
    if (novo) {
      setOcupado(true);
      const { data, error } = await sb().from("propriedades").insert({ ...dados, produtor_id: uid }).select().single();
      if (error) { setOcupado(false); return setMsg({ tipo: "erro", t: traduzirErro(error) }); }
      // já cria o primeiro lote e pasto se preenchidos
      if (lote.qtd) await sb().from("lotes").insert({ propriedade_id: data.id, nome: lote.nome, categoria: lote.nome, qtd_animais: Number(lote.qtd) });
      if (pasto.nome) await sb().from("pastos").insert({ propriedade_id: data.id, nome: pasto.nome, area_ha: n(pasto.area_ha), tipo_capim: pasto.tipo_capim || null });
      await baixarDados(uid);
      router.push("/produtor");
    } else {
      await executar(() => sb().from("propriedades").update(dados).eq("id", propriedade!.id), "Propriedade atualizada.");
    }
  }

  function pegarLocalizacao() {
    setLocalizando(true);
    navigator.geolocation?.getCurrentPosition(
      (p) => { setF((x) => ({ ...x, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) })); setLocalizando(false); },
      () => { setMsg({ tipo: "erro", t: "Não consegui a localização. Pode deixar em branco." }); setLocalizando(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function apagarConta() {
    if (!confirm("Apagar sua conta e TODOS os seus dados (propriedades, registros, fotos, conversas)? Isso não pode ser desfeito.")) return;
    setOcupado(true);
    let r: Response;
    try {
      r = await fetch("/api/conta", { method: "DELETE", headers: await cabecalhoAuth(true) });
    } catch (e) {
      setOcupado(false);
      return setMsg({ tipo: "erro", t: traduzirErro(e) });
    }
    if (!r.ok) {
      setOcupado(false);
      const j = await r.json().catch(() => ({}) as { erro?: string });
      return setMsg({ tipo: "erro", t: `Não foi possível apagar agora. ${j.erro ?? "Tente de novo com internet."}` });
    }
    await limparLocal();
    localStorage.clear();
    window.location.href = "/entrar";
  }

  return (
    <div className="space-y-5">
      <Cabecalho titulo={novo ? "Cadastrar propriedade" : "Propriedade e conta"} voltar={novo ? undefined : "/produtor"} />
      {msg && <Aviso tipo={msg.tipo}>{msg.t}</Aviso>}

      <form onSubmit={salvarPropriedade} className="cartao entrada space-y-4">
        <TituloSecao icone={House}>Propriedade</TituloSecao>
        <label className="block"><span className="rotulo">Nome do sítio/fazenda</span>
          <input className="campo" required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Sítio Boa Vista" /></label>
        <label className="block"><span className="rotulo">Município</span>
          <input className="campo" value={f.municipio} onChange={(e) => setF({ ...f, municipio: e.target.value })} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="rotulo">Área (hectares)</span>
            <input className="campo" inputMode="decimal" value={f.area_ha} onChange={(e) => setF({ ...f, area_ha: e.target.value })} /></label>
          <label className="block"><span className="rotulo">Preço do litro (R$)</span>
            <input className="campo" inputMode="decimal" value={f.preco} onChange={(e) => setF({ ...f, preco: e.target.value })} placeholder="2,40" /></label>
        </div>
        <button type="button" className={`botao-sec w-full ${f.latitude ? "bg-pasto-50 ring-pasto-200" : ""}`} onClick={pegarLocalizacao} disabled={localizando}>
          {localizando ? <LoaderCircle className="h-5 w-5 animate-spin" /> : f.latitude ? <MapPin className="h-5 w-5 text-pasto-600" /> : <LocateFixed className="h-5 w-5" />}
          {f.latitude ? `Localização salva (${Number(f.latitude).toFixed(3)}, ${Number(f.longitude).toFixed(3)})` : "Usar minha localização"}
        </button>

        {novo && (
          <>
            <div className="border-t border-creme-200 pt-4">
              <TituloSecao icone={Beef} cor="terra">Rebanho (por lote)</TituloSecao>
            </div>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <select className="campo" value={lote.nome} onChange={(e) => setLote({ ...lote, nome: e.target.value })}>
                {CATEGORIAS_LOTE.map((c) => <option key={c}>{c}</option>)}
              </select>
              <input className="campo" inputMode="numeric" placeholder="Qtd" value={lote.qtd} onChange={(e) => setLote({ ...lote, qtd: e.target.value })} />
            </div>
            <div className="border-t border-creme-200 pt-4">
              <TituloSecao icone={Sprout}>Um pasto <span className="text-base font-semibold text-mata-900/50">(pode adicionar outros depois)</span></TituloSecao>
            </div>
            <input className="campo" placeholder="Nome do pasto (ex.: Pasto da baixada)" value={pasto.nome} onChange={(e) => setPasto({ ...pasto, nome: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <input className="campo" placeholder="Capim (ex.: braquiária)" value={pasto.tipo_capim} onChange={(e) => setPasto({ ...pasto, tipo_capim: e.target.value })} />
              <input className="campo" inputMode="decimal" placeholder="Área (ha)" value={pasto.area_ha} onChange={(e) => setPasto({ ...pasto, area_ha: e.target.value })} />
            </div>
          </>
        )}
        <button className="botao w-full" disabled={ocupado || !online}>
          {ocupado && <LoaderCircle className="h-5 w-5 animate-spin" />}
          {novo ? "Salvar e começar" : "Salvar alterações"}
        </button>
        {!online && <p className="text-base text-mata-900/60">Cadastro precisa de internet.</p>}
      </form>

      {!novo && (
        <>
          <section className="cartao entrada space-y-4" style={cascata(1)}>
            <TituloSecao icone={Beef} cor="terra">Lotes do rebanho</TituloSecao>
            {lotes.length > 0 && (
              <ul className="divide-y divide-creme-200">
                {lotes.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-3">
                    <span className="font-semibold">{l.nome}</span>
                    <span className="flex items-center gap-2">
                      <span className="etiqueta num bg-creme-100 text-mata-800">{l.qtd_animais} animais</span>
                      <button className="flex h-10 w-10 items-center justify-center rounded-xl text-mata-900/35 transition active:bg-red-50 active:text-red-700" aria-label={`Apagar o lote ${l.nome}`}
                        onClick={() => confirm(`Apagar o lote ${l.nome}?`) && executar(() => sb().from("lotes").delete().eq("id", l.id), "Lote apagado.")}>
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <input className="campo" list="cats" value={lote.nome} onChange={(e) => setLote({ ...lote, nome: e.target.value })} aria-label="Nome do lote" />
              <datalist id="cats">{CATEGORIAS_LOTE.map((c) => <option key={c} value={c} />)}</datalist>
              <input className="campo" inputMode="numeric" placeholder="Qtd" value={lote.qtd} onChange={(e) => setLote({ ...lote, qtd: e.target.value })} aria-label="Quantidade" />
            </div>
            <button className="botao-sec w-full" disabled={ocupado || !lote.qtd}
              onClick={() => executar(() => sb().from("lotes").insert({ propriedade_id: propriedade!.id, nome: lote.nome, categoria: lote.nome, qtd_animais: Number(lote.qtd) }), "Lote adicionado.").then(() => setLote({ ...lote, qtd: "" }))}>
              <Plus className="h-5 w-5" strokeWidth={2.6} /> Adicionar lote
            </button>
          </section>

          <Link href="/produtor/pastos" className="cartao entrada flex items-center gap-3 transition active:scale-[0.98]" style={cascata(2)}>
            <Selo icone={Sprout} tamanho="sm" />
            <span className="flex-1">
              <span className="block text-lg font-extrabold">Pastos</span>
              <span className="text-base text-mata-900/55">{pastos.length} cadastrado{pastos.length === 1 ? "" : "s"}. Gerencie na aba Pasto.</span>
            </span>
            <ChevronRight className="h-6 w-6 text-mata-900/30" />
          </Link>

          <section className="cartao entrada space-y-3" style={cascata(3)}>
            <TituloSecao icone={UserRound} cor="creme">Minha conta</TituloSecao>
            <input className="campo" value={perfilF.nome} onChange={(e) => setPerfilF({ ...perfilF, nome: e.target.value })} placeholder="Nome" aria-label="Nome" />
            <input className="campo" value={perfilF.telefone} onChange={(e) => setPerfilF({ ...perfilF, telefone: e.target.value })} placeholder="WhatsApp" inputMode="tel" aria-label="WhatsApp" />
            <button className="botao-sec w-full" disabled={ocupado}
              onClick={() => executar(() => sb().from("usuarios").update({ nome: perfilF.nome, telefone: perfilF.telefone }).eq("id", uid), "Dados salvos.").then(() => recarregarPerfil())}>
              Salvar meus dados
            </button>
          </section>

          <ConectarTelegram uid={uid} online={online} estilo={cascata(4)} />
          <ConectarWhatsApp uid={uid} online={online} estilo={cascata(4)} />

          <section className="entrada space-y-3" style={cascata(5)}>
            <button className="botao-escuro w-full" onClick={() => {
              if (pendentes > 0 && !confirm(`Há ${pendentes} registro(s) ainda não enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?`)) return;
              void sair();
            }}><LogOut className="h-5 w-5" /> Sair da conta</button>
            <button className="botao-perigo w-full" onClick={apagarConta} disabled={ocupado || !online}><Trash2 className="h-5 w-5" /> Apagar minha conta e meus dados</button>
          </section>
        </>
      )}
    </div>
  );
}
