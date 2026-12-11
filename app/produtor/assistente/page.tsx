"use client";
import { postarApi } from "@/lib/api";
import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { MessageCircle, MessageCirclePlus, Mic, Send, SendHorizontal, Sparkles, Square, UserRoundCheck } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { Aviso, Cabecalho, Carregando, Simbolo, cascata } from "@/components/ui";
import { sb } from "@/lib/supabase";
import { useVoz } from "@/lib/voz";
import { ATALHOS_ASSISTENTE } from "@/lib/perguntas";
import type { MensagemChat } from "@/lib/tipos";

const CHAVE = "cowlow:conversa";
const NOVA = "nova";

function Chat() {
  const params = useSearchParams();
  const triagemId = params.get("triagem");
  const { online, sessao } = useSessao();
  const [conversaId, setConversaId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<(MensagemChat & { tecnico?: boolean })[]>([]);
  // vindo de uma análise por foto: a pergunta já chega escrita, o produtor só toca em enviar
  const [texto, setTexto] = useState(() => (params.get("pergunta") ?? "").slice(0, 600));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = localStorage.getItem(CHAVE);
    if (id === NOVA || !navigator.onLine || !sessao) return;
    // sem conversa guardada: abre a mais recente (pode ter vindo do WhatsApp)
    const consulta = id
      ? sb().from("conversas").select("id,mensagens").eq("id", id).maybeSingle()
      : sb().from("conversas").select("id,mensagens").eq("usuario_id", sessao.user.id).order("atualizado_em", { ascending: false }).limit(1).maybeSingle();
    consulta.then(({ data }) => {
      if (data) {
        setConversaId(data.id);
        setMsgs((data.mensagens as MensagemChat[]) ?? []);
      }
    });
  }, [sessao]);

  // Em navegadores novos scrollIntoView devolve uma Promise; o efeito não pode retorná-la.
  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, enviando]);

  async function enviar(pergunta: string) {
    const p = pergunta.trim();
    if (!p || enviando) return;
    setErro(null);
    setTexto("");
    setMsgs((m) => [...m, { papel: "produtor", texto: p, em: new Date().toISOString() }]);
    setEnviando(true);
    try {
      const j = await postarApi<{ conversa_id: string; resposta: string; sugerir_tecnico: boolean }>(
        "/api/assistente",
        { conversa_id: conversaId, mensagem: p, triagem_id: triagemId },
      );
      setConversaId(j.conversa_id);
      localStorage.setItem(CHAVE, j.conversa_id);
      setMsgs((m) => [...m, { papel: "assistente", texto: j.resposta, em: new Date().toISOString(), tecnico: j.sugerir_tecnico }]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "O assistente não respondeu. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  const voz = useVoz((t) => void enviar(t));

  function novaConversa() {
    localStorage.setItem(CHAVE, NOVA);
    setConversaId(null);
    setMsgs([]);
  }

  return (
    <div className="flex min-h-[calc(100vh-14rem)] flex-col gap-4">
      <Cabecalho
        titulo="Assistente"
        subtitulo="Pasto, solo, alimentação e custos"
        acao={msgs.length > 0 ? (
          <button className="botao-icone" onClick={novaConversa} aria-label="Nova conversa"><MessageCirclePlus className="h-6 w-6" /></button>
        ) : undefined}
      />
      {!online && <Aviso tipo="alerta">O assistente precisa de internet.</Aviso>}

      <div className="flex-1 space-y-3">
        {msgs.length === 0 && (
          <div className="space-y-4">
            <div className="cartao entrada flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-creme-100"><Simbolo className="h-9" /></span>
              <p className="text-base leading-relaxed text-mata-900/75">
                Tiro dúvidas sobre pasto, solo, alimentação do rebanho e custos. Não substituo o técnico nem o veterinário: quando for preciso, eu aviso.
              </p>
            </div>
            <p className="flex items-center gap-2 px-1 font-extrabold"><Sparkles className="h-5 w-5 text-pasto-600" /> Perguntas comuns</p>
            {ATALHOS_ASSISTENTE.map((a, i) => (
              <button key={a} className="cartao entrada block w-full p-4 text-left font-semibold transition active:scale-[0.98] active:bg-pasto-50 disabled:opacity-50" style={cascata(i + 1)} onClick={() => enviar(a)} disabled={!online}>
                {a}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => {
          const eu = m.papel === "produtor";
          return (
            <div key={i} className={`flex animate-subir items-end gap-2 ${eu ? "justify-end" : "justify-start"}`}>
              {!eu && <span className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-mata-900/5"><Simbolo className="h-6" /></span>}
              <div className={`max-w-[85%] rounded-3xl px-4 py-3 leading-relaxed whitespace-pre-wrap ${eu ? "rounded-br-lg bg-mata-900 text-white" : "rounded-bl-lg bg-white shadow-sm ring-1 ring-mata-900/5"}`}>
                {m.canal === "whatsapp" && (
                  <span className={`mb-1 flex items-center gap-1 text-xs font-bold ${eu ? "text-white/60" : "text-pasto-700"}`}>
                    <MessageCircle className="h-3.5 w-3.5" /> pelo WhatsApp
                  </span>
                )}
                {m.canal === "telegram" && (
                  <span className={`mb-1 flex items-center gap-1 text-xs font-bold ${eu ? "text-white/60" : "text-pasto-700"}`}>
                    <Send className="h-3.5 w-3.5" /> pelo Telegram
                  </span>
                )}
                {m.texto}
                {m.tecnico && (
                  <span className="mt-3 flex items-center gap-2 rounded-2xl bg-terra-100 px-3 py-2.5 text-base font-bold text-terra-700">
                    <UserRoundCheck className="h-5 w-5 shrink-0" /> Vale chamar um técnico ou veterinário de confiança.
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {enviando && (
          <div className="flex animate-surgir items-end gap-2">
            <span className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-mata-900/5"><Simbolo className="h-6" /></span>
            <div className="flex gap-1.5 rounded-3xl rounded-bl-lg bg-white px-5 py-4 shadow-sm ring-1 ring-mata-900/5" aria-label="Pensando">
              {[0, 1, 2].map((k) => <span key={k} className="h-2.5 w-2.5 animate-bounce rounded-full bg-pasto-600" style={{ animationDelay: `${k * 150}ms` }} />)}
            </div>
          </div>
        )}
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div ref={fim} />
      </div>

      <form className="sticky bottom-28 z-10 flex items-center gap-2 rounded-3xl bg-white p-2 shadow-[0_10px_30px_-12px_rgba(15,36,22,0.35)] ring-1 ring-mata-900/5" onSubmit={(e) => { e.preventDefault(); void enviar(texto); }}>
        <button type="button" onClick={voz.ouvindo ? voz.parar : voz.ouvir} disabled={!online}
          className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white transition active:scale-95 disabled:opacity-45 ${voz.ouvindo ? "bg-red-600" : "bg-pasto-600"}`} aria-label={voz.ouvindo ? "Parar" : "Falar a pergunta"}>
          {voz.ouvindo && <span className="absolute inset-0 animate-onda rounded-2xl bg-red-500" aria-hidden />}
          {voz.ouvindo ? <Square className="relative h-5 w-5 fill-current" /> : <Mic className="h-6 w-6" />}
        </button>
        <input className="min-h-12 flex-1 bg-transparent px-2 text-lg placeholder:text-mata-900/35 focus:outline-none" value={voz.ouvindo ? voz.parcial : texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva sua dúvida" maxLength={1000} aria-label="Sua dúvida" />
        <button className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-mata-900 text-white transition active:scale-95 disabled:opacity-30" disabled={!texto.trim() || enviando || !online} aria-label="Enviar">
          <SendHorizontal className="h-5 w-5" />
        </button>
      </form>
      {voz.erro && <Aviso tipo="alerta">{voz.erro}</Aviso>}
    </div>
  );
}

export default function Assistente() {
  return (
    <Suspense fallback={<Carregando />}>
      <Chat />
    </Suspense>
  );
}
