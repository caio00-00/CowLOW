"use client";
import { useCallback, useEffect, useState } from "react";
import { CircleCheck, LoaderCircle, RefreshCw, Send, Unlink } from "lucide-react";
import { postarApi } from "@/lib/api";
import { sb } from "@/lib/supabase";
import { Aviso, Selo } from "./ui";

/** Usuário do bot no Telegram, sem @ (ex.: CowLowAppBot). Sem ele, o cartão não aparece. */
export const BOT_TELEGRAM = (process.env.NEXT_PUBLIC_TELEGRAM_BOT ?? "").replace(/^@/, "").trim();
export const linkTelegram = (codigo?: string) => `https://t.me/${BOT_TELEGRAM}${codigo ? `?start=${codigo}` : ""}`;

/**
 * Cartão "Conectar Telegram": gera o código de 6 números. O link t.me/<bot>?start=<código>
 * já entrega o código ao bot quando o produtor toca em "Iniciar" no Telegram.
 */
export function ConectarTelegram({ uid, online, estilo }: { uid: string; online: boolean; estilo?: React.CSSProperties }) {
  const [conectado, setConectado] = useState<boolean | null>(null);
  const [codigo, setCodigo] = useState<{ codigo: string; expira_em: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const conferir = useCallback(async () => {
    const { data } = await sb().from("usuarios").select("telegram_id").eq("id", uid).maybeSingle();
    const ok = Boolean((data as { telegram_id?: string | null } | null)?.telegram_id);
    setConectado(ok);
    if (ok) setCodigo(null);
    return ok;
  }, [uid]);

  useEffect(() => {
    if (BOT_TELEGRAM && online) void conferir();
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

  if (!BOT_TELEGRAM) return null;

  async function gerar() {
    setErro(null);
    setOcupado(true);
    try {
      setCodigo(await postarApi<{ codigo: string; expira_em: string }>("/api/telegram/vincular", {}));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui gerar o código.");
    } finally {
      setOcupado(false);
    }
  }

  async function desconectar() {
    if (!confirm("Desconectar o Telegram desta conta? Seus dados continuam no app.")) return;
    setOcupado(true);
    const { error } = await sb().from("usuarios").update({ telegram_id: null, telegram_vinculado_em: null }).eq("id", uid);
    setOcupado(false);
    if (error) setErro("Não consegui desconectar agora. Tente de novo com internet.");
    else setConectado(false);
  }

  return (
    <section className="cartao entrada space-y-3" style={estilo}>
      <h2 className="flex items-center gap-3 text-lg font-extrabold">
        <Selo icone={Send} tamanho="sm" /> Telegram
      </h2>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {conectado ? (
        <>
          <p className="flex items-center gap-2 font-bold text-pasto-700"><CircleCheck className="h-5 w-5" /> Telegram conectado</p>
          <p className="text-base leading-relaxed text-mata-900/70">
            Mande áudio ou texto para o CowLOW no Telegram: &quot;tirei 172 litros hoje&quot;, &quot;quanto tá custando meu litro?&quot;. Tudo aparece aqui no app.
          </p>
          <a className="botao w-full" href={linkTelegram()} target="_blank" rel="noreferrer">
            <Send className="h-5 w-5" /> Abrir conversa
          </a>
          <button className="botao-sec w-full" onClick={desconectar} disabled={ocupado || !online}><Unlink className="h-5 w-5" /> Desconectar</button>
        </>
      ) : codigo ? (
        <>
          <p className="text-base leading-relaxed text-mata-900/70">
            Toque no botão e, no Telegram, em <b>Iniciar</b>. Se não conectar sozinho, mande este código para o bot. Ele vale 15 minutos.
          </p>
          <p className="rounded-2xl bg-creme-100 py-4 text-center text-4xl font-black tracking-[0.3em] text-mata-900" aria-label={`Código ${codigo.codigo.split("").join(" ")}`}>
            {codigo.codigo}
          </p>
          <a className="botao w-full" href={linkTelegram(codigo.codigo)} target="_blank" rel="noreferrer">
            <Send className="h-5 w-5" /> Abrir o Telegram com o código
          </a>
          <button className="botao-sec w-full" onClick={() => void conferir()}><RefreshCw className="h-5 w-5" /> Já mandei</button>
        </>
      ) : (
        <>
          <p className="text-base leading-relaxed text-mata-900/70">
            Registre leite e gastos mandando áudio no Telegram, sem abrir o app. O áudio é transcrito por um serviço de inteligência artificial (Google Gemini).
          </p>
          <button className="botao w-full" onClick={gerar} disabled={ocupado || !online || conectado === null}>
            {ocupado ? <LoaderCircle className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Conectar Telegram
          </button>
        </>
      )}
    </section>
  );
}
