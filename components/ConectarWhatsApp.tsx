"use client";
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, LoaderCircle, MessageCircle, RefreshCw, Unlink } from "lucide-react";
import { postarApi } from "@/lib/api";
import { sb } from "@/lib/supabase";
import { Aviso, Selo } from "./ui";

const BOT = (process.env.NEXT_PUBLIC_WHATSAPP_BOT ?? "").replace(/\D/g, "");

/** Cartão "Conectar WhatsApp": gera o código de 6 números e mostra se o número já está conectado. */
export function ConectarWhatsApp({ uid, online, estilo }: { uid: string; online: boolean; estilo?: React.CSSProperties }) {
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [codigo, setCodigo] = useState<{ codigo: string; expira_em: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const conferir = useCallback(async () => {
    const { data } = await sb().from("usuarios").select("whatsapp_id").eq("id", uid).maybeSingle();
    const ok = Boolean(data?.whatsapp_id);
    setConectado(ok);
    if (ok) setCodigo(null);
    return ok;
  }, [uid]);

  useEffect(() => {
    if (BOT && online) void conferir();
  }, [conferir, online]);

  // enquanto o código está na tela, confere a cada 5 s se o bot já conectou
  useEffect(() => {
    if (!codigo) return;
    const t = setInterval(() => {
      if (new Date(codigo.expira_em).getTime() < Date.now()) setCodigo(null);
      else void conferir();
    }, 5000);
    return () => clearInterval(t);
  }, [codigo, conferir]);

  if (!BOT) return null;

  async function gerar() {
    setErro(null);
    setOcupado(true);
    try {
      setCodigo(await postarApi<{ codigo: string; expira_em: string }>("/api/whatsapp/vincular", {}));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui gerar o código.");
    } finally {
      setOcupado(false);
    }
  }

  async function desconectar() {
    if (!confirm("Desconectar o WhatsApp desta conta? Seus dados continuam no app.")) return;
    setOcupado(true);
    const { error } = await sb().from("usuarios").update({ whatsapp_id: null, whatsapp_vinculado_em: null }).eq("id", uid);
    setOcupado(false);
    if (error) setErro("Não consegui desconectar agora. Tente de novo com internet.");
    else setConectado(false);
  }

  return (
    <section className="cartao entrada space-y-3" style={estilo}>
      <h2 className="flex items-center gap-3 text-lg font-extrabold">
        <Selo icone={MessageCircle} tamanho="sm" /> WhatsApp
      </h2>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {conectado ? (
        <>
          <p className="flex items-center gap-2 font-bold text-pasto-700"><CircleCheck className="h-5 w-5" /> Número conectado</p>
          <p className="text-base leading-relaxed text-mata-900/70">
            Mande áudio ou texto para o LacZap no WhatsApp: &quot;tirei 172 litros hoje&quot;, &quot;quanto tá custando meu litro?&quot;. Tudo aparece aqui no app.
          </p>
          <a className="botao w-full" href={`https://wa.me/${BOT}?text=${encodeURIComponent("menu")}`} target="_blank" rel="noreferrer">
            <MessageCircle className="h-5 w-5" /> Abrir conversa
          </a>
          <button className="botao-sec w-full" onClick={desconectar} disabled={ocupado || !online}><Unlink className="h-5 w-5" /> Desconectar</button>
        </>
      ) : codigo ? (
        <>
          <p className="text-base leading-relaxed text-mata-900/70">Mande este código para o LacZap no WhatsApp. Ele vale 15 minutos.</p>
          <p className="rounded-2xl bg-creme-100 py-4 text-center text-4xl font-black tracking-[0.3em] text-mata-900" aria-label={`Código ${codigo.codigo.split("").join(" ")}`}>
            {codigo.codigo}
          </p>
          <a className="botao w-full" href={`https://wa.me/${BOT}?text=${codigo.codigo}`} target="_blank" rel="noreferrer">
            <MessageCircle className="h-5 w-5" /> Abrir o WhatsApp com o código
          </a>
          <button className="botao-sec w-full" onClick={() => void conferir()}><RefreshCw className="h-5 w-5" /> Já mandei</button>
        </>
      ) : (
        <>
          <p className="text-base leading-relaxed text-mata-900/70">
            Registre leite e gastos mandando áudio no WhatsApp, sem abrir o app. O áudio é transcrito por um serviço de inteligência artificial (Google Gemini).
          </p>
          <button className="botao w-full" onClick={gerar} disabled={ocupado || !online || conectado === null}>
            {ocupado ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <MessageCircle className="h-5 w-5" />} Conectar WhatsApp
          </button>
        </>
      )}
    </section>
  );
}
