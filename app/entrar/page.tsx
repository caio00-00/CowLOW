"use client";
import { traduzirErro } from "@/lib/erros";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail, Phone, ShieldCheck, UserRound } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useSessao } from "@/components/Sessao";
import { Aviso, LogoVaca, Segmento } from "@/components/ui";

function CampoIcone({ icone: Icone, children }: { icone: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icone className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-mata-900/40" strokeWidth={2.2} aria-hidden />
      {children}
    </div>
  );
}

export default function Entrar() {
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [consentimento, setConsentimento] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const { sessao, online } = useSessao();
  const router = useRouter();

  useEffect(() => {
    if (sessao) router.replace("/");
  }, [sessao, router]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setMsg(null);
    if (!online) return setErro("Para entrar ou criar a conta é preciso internet (só na primeira vez).");
    setEnviando(true);
    try {
      if (modo === "criar") {
        if (!consentimento) throw new Error("Para usar o app, marque que concorda com o uso dos dados.");
        const { data, error } = await sb().auth.signUp({
          email: email.trim(),
          password: senha,
          options: { data: { nome: nome.trim(), telefone: telefone.trim(), consentimento: "true" } },
        });
        if (error) throw error;
        if (!data.session) setMsg("Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.");
      } else {
        const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw new Error(traduzirErro(error));
      }
    } catch (e) {
      setErro(traduzirErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden">
      {/* fundo: colina verde suave */}
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-56 w-full text-pasto-100" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden>
        <path d="M0 70 C 90 30, 190 100, 400 50 L400 120 L0 120 Z" fill="currentColor" />
        <path d="M0 95 C 120 70, 260 120, 400 85 L400 120 L0 120 Z" className="text-pasto-200" fill="currentColor" />
      </svg>

      <div className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoVaca className="h-36 animate-crescer" />
          <p className="mt-3 animate-subir text-lg font-semibold text-mata-900/70 [animation-delay:150ms]">Baixe o custo do litro de leite</p>
        </div>

        <div className="entrada mb-4" style={{ "--i": 3 } as React.CSSProperties}>
          <Segmento
            rotulo="Entrar ou criar conta"
            valor={modo}
            aoMudar={(m) => { setModo(m); setErro(null); setMsg(null); }}
            opcoes={[{ v: "entrar", r: "Já tenho conta" }, { v: "criar", r: "Criar conta" }]}
          />
        </div>

        <form onSubmit={enviar} className="cartao entrada space-y-4" style={{ "--i": 4 } as React.CSSProperties}>
          {modo === "criar" && (
            <div className="animate-surgir space-y-4">
              <label className="block">
                <span className="rotulo">Seu nome</span>
                <CampoIcone icone={UserRound}>
                  <input className="campo pl-12" value={nome} onChange={(e) => setNome(e.target.value)} required autoComplete="name" />
                </CampoIcone>
              </label>
              <label className="block">
                <span className="rotulo">WhatsApp (com DDD)</span>
                <CampoIcone icone={Phone}>
                  <input className="campo pl-12" value={telefone} onChange={(e) => setTelefone(e.target.value)} inputMode="tel" placeholder="(34) 99999-9999" autoComplete="tel" />
                </CampoIcone>
              </label>
            </div>
          )}
          <label className="block">
            <span className="rotulo">E-mail</span>
            <CampoIcone icone={Mail}>
              <input className="campo pl-12" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
            </CampoIcone>
          </label>
          <label className="block">
            <span className="rotulo">Senha</span>
            <CampoIcone icone={Lock}>
              <input
                className="campo pr-14 pl-12"
                type={verSenha ? "text" : "password"}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
                minLength={6}
                autoComplete={modo === "criar" ? "new-password" : "current-password"}
              />
              <button
                type="button"
                onClick={() => setVerSenha(!verSenha)}
                className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-mata-900/50 active:bg-creme-200"
                aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}
              >
                {verSenha ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </CampoIcone>
          </label>

          {modo === "criar" && (
            <label className="flex animate-surgir gap-3 rounded-2xl bg-pasto-50 p-4 text-sm leading-relaxed text-mata-900/80 ring-1 ring-pasto-100">
              <input type="checkbox" className="mt-0.5 h-6 w-6 shrink-0 accent-pasto-600" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
              <span>
                <ShieldCheck className="mr-1 inline h-4 w-4 text-pasto-700" aria-hidden />
                Autorizo o LacZap a usar meu nome, telefone, a localização e as fotos da propriedade para calcular custos,
                fazer a triagem do pasto e analisar fotos da fazenda. As fotos ficam guardadas de forma privada. Textos e fotos
                enviados ao assistente são processados por serviços de inteligência artificial (Google Gemini) conforme os
                termos deles. Se eu conectar o WhatsApp, minhas mensagens e áudios para o LacZap passam pela Meta e ficam
                guardados na minha conta. Não envie CPF nem documentos. Posso apagar minha conta e meus dados quando quiser.
              </span>
            </label>
          )}

          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          {msg && <Aviso tipo="ok">{msg}</Aviso>}

          <button className="botao w-full" disabled={enviando}>
            {enviando ? (
              <><LoaderCircle className="h-5 w-5 animate-spin" /> Aguarde…</>
            ) : (
              <>{modo === "criar" ? "Criar minha conta" : "Entrar"} <ArrowRight className="h-5 w-5" strokeWidth={2.5} /></>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
