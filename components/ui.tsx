"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Camera, ChevronLeft, CircleAlert, CircleCheck, CloudOff, House, Info, LoaderCircle, MessagesSquare, Mic, RefreshCw,
  LogOut, Settings, Sprout, TriangleAlert, type LucideIcon,
} from "lucide-react";
import { useSessao } from "./Sessao";
import type { Papel } from "@/lib/tipos";
import { analiseFotoAtiva } from "@/lib/recursos";

/* ---------- Marca ---------- */

export function Logo({ className = "h-9" }: { className?: string }) {
  return <img src="/marca/logo-horizontal.png" alt="LacZap" className={`w-auto ${className}`} />;
}

export function LogoVaca({ className = "h-40" }: { className?: string }) {
  return <img src="/marca/logo-vaca.png" alt="LacZap" className={`w-auto ${className}`} />;
}

export function Simbolo({ className = "h-10" }: { className?: string }) {
  return <img src="/marca/simbolo.png" alt="" aria-hidden className={`w-auto ${className}`} />;
}

/** Microfone em ícone (usado em vários lugares). */
export function IconeMic({ className = "h-8 w-8" }: { className?: string }) {
  return <Mic className={className} strokeWidth={2.2} aria-hidden />;
}

type CorSelo = "pasto" | "terra" | "mata" | "creme" | "vermelho" | "ceu";

/** Ícone dentro de um quadrado arredondado colorido. */
export function Selo({ icone: Icone, cor = "pasto", tamanho = "md" }: { icone: LucideIcon; cor?: CorSelo; tamanho?: "sm" | "md" | "lg" }) {
  const cores: Record<CorSelo, string> = {
    pasto: "bg-pasto-100 text-pasto-700",
    terra: "bg-terra-100 text-terra-700",
    mata: "bg-mata-900 text-white",
    creme: "bg-creme-200 text-mata-800",
    vermelho: "bg-red-100 text-red-700",
    ceu: "bg-sky-100 text-sky-800",
  };
  const t = {
    sm: "h-9 w-9 rounded-xl [&>svg]:h-5 [&>svg]:w-5",
    md: "h-12 w-12 rounded-2xl [&>svg]:h-6 [&>svg]:w-6",
    lg: "h-14 w-14 rounded-2xl [&>svg]:h-7 [&>svg]:w-7",
  }[tamanho];
  return (
    <span className={`flex shrink-0 items-center justify-center ${cores[cor]} ${t}`} aria-hidden>
      <Icone strokeWidth={2.2} />
    </span>
  );
}

/* ---------- Conexão ---------- */

/** Aviso visual de offline e de quantos registros aguardam envio. */
export function BarraConexao() {
  const { online, pendentes, sincronizandoAgora, sincronizarAgora, ultimoErroSync } = useSessao();
  if (online && pendentes === 0 && !ultimoErroSync) return null;
  return (
    <div
      role="status"
      className={`sticky top-0 z-50 animate-surgir px-4 py-2.5 text-base font-bold ${online ? "bg-amber-100 text-amber-950" : "bg-mata-900 text-white"}`}
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          {online ? <RefreshCw className={`h-5 w-5 ${sincronizandoAgora ? "animate-spin" : ""}`} /> : <CloudOff className="h-5 w-5" />}
          {pendentes > 0
            ? `${pendentes} registro${pendentes > 1 ? "s" : ""} aguardando envio`
            : online
              ? "Tudo enviado"
              : "Sem internet. Seus registros ficam no celular"}
        </span>
        {online && pendentes > 0 && (
          <button className="rounded-xl bg-amber-950 px-3 py-1.5 text-sm text-white transition active:scale-95" onClick={sincronizarAgora} disabled={sincronizandoAgora}>
            {sincronizandoAgora ? "Enviando…" : "Enviar agora"}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Navegação do produtor ---------- */

const ABAS: { href: string; rotulo: string; icone: LucideIcon | "mic" }[] = [
  { href: "/produtor", rotulo: "Início", icone: House },
  { href: "/produtor/pastos", rotulo: "Pasto", icone: Sprout },
  { href: "/produtor/registrar", rotulo: "Registrar", icone: "mic" },
  // análise por foto desligada por enquanto (lib/recursos.ts): a aba volta a ser "Foto" quando ligar
  analiseFotoAtiva()
    ? { href: "/produtor/foto", rotulo: "Foto", icone: Camera }
    : { href: "/produtor/propriedade", rotulo: "Conta", icone: Settings },
  { href: "/produtor/assistente", rotulo: "Assistente", icone: MessagesSquare },
];

/** Barra superior com a logo e o acesso à propriedade/conta. */
export function TopoProdutor() {
  const caminho = usePathname();
  const ativo = caminho.startsWith("/produtor/propriedade");
  return (
    <header className="sticky top-0 z-30 border-b border-mata-900/5 bg-creme-100/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
        <Link href="/produtor" aria-label="Início">
          <Logo className="h-11" />
        </Link>
        <Link
          href="/produtor/propriedade"
          aria-label="Propriedade e conta"
          className={ativo ? "botao-icone bg-mata-900 text-white ring-mata-900" : "botao-icone"}
        >
          <Settings className="h-6 w-6" strokeWidth={2.2} />
        </Link>
      </div>
    </header>
  );
}

/** Menu inferior: quatro abas e o microfone sempre à vista no meio. */
export function MenuProdutor() {
  const caminho = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]" aria-label="Menu principal">
      <div className="mx-auto max-w-xl px-3 pb-3">
        <ul className="grid grid-cols-5 items-end rounded-[1.75rem] bg-white/95 px-1 shadow-[0_10px_40px_-10px_rgba(15,36,22,0.35)] ring-1 ring-mata-900/5 backdrop-blur">
          {ABAS.map((a) => {
            const ativo = a.href === "/produtor" ? caminho === "/produtor" : caminho.startsWith(a.href);
            if (a.icone === "mic")
              return (
                <li key={a.href} className="flex justify-center">
                  <Link
                    href={a.href}
                    aria-label="Registrar por voz"
                    aria-current={ativo ? "page" : undefined}
                    className={`-mt-7 mb-2 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full text-white shadow-[0_10px_24px_-6px_rgba(76,138,26,0.75)] ring-[6px] ring-creme-100 transition duration-200 active:scale-95 ${ativo ? "bg-mata-900" : "bg-pasto-600"}`}
                  >
                    <Mic className="h-8 w-8" strokeWidth={2.2} />
                  </Link>
                </li>
              );
            const Icone = a.icone;
            return (
              <li key={a.href}>
                <Link
                  href={a.href}
                  aria-current={ativo ? "page" : undefined}
                  className={`group flex min-h-[4.25rem] flex-col items-center justify-center gap-0.5 text-[0.8rem] font-bold transition-colors ${ativo ? "text-mata-900" : "text-mata-900/45"}`}
                >
                  <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-all duration-300 ${ativo ? "bg-pasto-100 text-pasto-700" : "group-active:bg-creme-200"}`}>
                    <Icone className="h-6 w-6" strokeWidth={ativo ? 2.4 : 2} />
                  </span>
                  {a.rotulo}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}

/** Barra superior da área do administrador. */
export function TopoEquipe({ papel, aoSair, extra }: { papel: string; aoSair: () => void; extra?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-mata-900/5 bg-creme-100/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-3">
          <Logo className="h-10" />
          <span className="etiqueta hidden bg-mata-900 text-white sm:inline-flex">{papel}</span>
        </div>
        <div className="flex items-center gap-2">
          {extra}
          <button className="botao-icone" onClick={aoSair} aria-label="Sair"><LogOut className="h-5 w-5" /></button>
        </div>
      </div>
    </header>
  );
}

/* ---------- Estrutura ---------- */

/** Protege uma área do app por papel. */
export function Guarda({ papeis, children }: { papeis: Papel[]; children: React.ReactNode }) {
  const { carregando, sessao, perfil } = useSessao();
  const router = useRouter();
  useEffect(() => {
    if (carregando) return;
    if (!sessao) router.replace("/entrar");
    else if (perfil && !papeis.includes(perfil.papel)) router.replace("/");
  }, [carregando, sessao, perfil, papeis, router]);
  if (carregando || !sessao || !perfil || !papeis.includes(perfil.papel)) return <Carregando tela />;
  return <>{children}</>;
}

export function Carregando({ texto = "Carregando…", tela = false }: { texto?: string; tela?: boolean }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 text-mata-900/60 ${tela ? "min-h-screen" : "min-h-[50vh]"}`} role="status">
      <Simbolo className="h-16 animate-flutuar" />
      <span className="flex items-center gap-2 text-base font-semibold">
        <LoaderCircle className="h-5 w-5 animate-spin" /> {texto}
      </span>
    </div>
  );
}

export function Cabecalho({ titulo, subtitulo, voltar, acao }: { titulo: string; subtitulo?: string; voltar?: string; acao?: React.ReactNode }) {
  return (
    <header className="mb-5 flex animate-surgir items-center gap-3">
      {voltar && (
        <Link href={voltar} className="botao-icone" aria-label="Voltar">
          <ChevronLeft className="h-6 w-6" strokeWidth={2.4} />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="titulo truncate">{titulo}</h1>
        {subtitulo && <p className="text-base text-mata-900/60">{subtitulo}</p>}
      </div>
      {acao}
    </header>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "alerta" | "erro" | "ok"; children: React.ReactNode }) {
  const { cor, Icone } = {
    info: { cor: "bg-sky-50 text-sky-950 ring-sky-200", Icone: Info },
    alerta: { cor: "bg-amber-50 text-amber-950 ring-amber-200", Icone: TriangleAlert },
    erro: { cor: "bg-red-50 text-red-950 ring-red-200", Icone: CircleAlert },
    ok: { cor: "bg-pasto-50 text-mata-900 ring-pasto-200", Icone: CircleCheck },
  }[tipo];
  return (
    <div className={`flex animate-subir gap-3 rounded-2xl p-4 ring-1 ${cor}`} role={tipo === "erro" ? "alert" : undefined}>
      <Icone className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
      <div className="min-w-0 flex-1 text-base leading-relaxed">{children}</div>
    </div>
  );
}

/** Estado vazio com ícone e texto curto. */
export function Vazio({ icone: Icone, titulo, texto, children }: { icone: LucideIcon; titulo: string; texto?: string; children?: React.ReactNode }) {
  return (
    <div className="flex animate-surgir flex-col items-center gap-2 rounded-3xl border-2 border-dashed border-creme-300 px-6 py-8 text-center">
      <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-creme-200 text-mata-800">
        <Icone className="h-7 w-7" strokeWidth={2} />
      </span>
      <p className="font-extrabold">{titulo}</p>
      {texto && <p className="text-base text-mata-900/60">{texto}</p>}
      {children}
    </div>
  );
}

/** Abas em formato de segmento (filtros, alternâncias). */
export function Segmento<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: { v: T; r: string; icone?: LucideIcon }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <div className="segmento" style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }} role="group" aria-label={rotulo}>
      {opcoes.map(({ v, r, icone: I }) => (
        <button key={v} type="button" aria-pressed={valor === v} onClick={() => aoMudar(v)}>
          {I && <I className="h-5 w-5" strokeWidth={2.2} />}
          <span className="truncate">{r}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- Utilidades ---------- */

export function linkWhatsApp(telefone: string | null | undefined, texto: string) {
  const num = (telefone ?? "").replace(/\D/g, "");
  const comDDI = num && !num.startsWith("55") ? `55${num}` : num;
  return `https://wa.me/${comDDI}?text=${encodeURIComponent(texto)}`;
}

export function dataBR(iso: string | null | undefined, comHora = false) {
  if (!iso) return "—";
  const d = iso.length === 10 ? new Date(iso + "T12:00:00") : new Date(iso);
  return d.toLocaleDateString("pt-BR", comHora ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Estilo para a entrada em cascata (classe "entrada"). */
export const cascata = (i: number) => ({ "--i": i }) as React.CSSProperties;
