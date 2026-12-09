"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* Tipos mínimos da Web Speech API (não vêm no TypeScript padrão) */
interface ResultadoFala { 0: { transcript: string }; isFinal: boolean }
interface EventoFala { resultIndex: number; results: ArrayLike<ResultadoFala> }
interface Reconhecedor {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: EventoFala) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function criarReconhecedor(): Reconhecedor | null {
  if (typeof window === "undefined") return null;
  const W = window as unknown as { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  return C ? new C() : null;
}

const ERROS: Record<string, string> = {
  "not-allowed": "O microfone não foi liberado. Toque no cadeado ao lado do endereço do site, permita o microfone e tente de novo.",
  "no-speech": "Não ouvi nada. Tente de novo, mais perto do celular.",
  "audio-capture": "Não achei o microfone do aparelho. Veja se outro app está usando o microfone.",
  "language-not-supported": "Este navegador não reconhece voz em português. Use o Google Chrome ou digite.",
};

/** Identifica o navegador para dar uma dica que resolva o problema de verdade. */
function navegador(): "brave" | "samsung" | "ios" | "opera" | "edge-android" | "firefox" | "chrome" | "outro" {
  if (typeof navigator === "undefined") return "outro";
  const ua = navigator.userAgent;
  if ((navigator as unknown as { brave?: unknown }).brave) return "brave";
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/OPR\/|Opera/.test(ua)) return "opera";
  if (/EdgA\//.test(ua)) return "edge-android";
  if (/Firefox|FxiOS/.test(ua)) return "firefox";
  if (/Chrome\//.test(ua)) return "chrome";
  return "outro";
}

/**
 * Erro "network": o navegador não alcançou o serviço de voz dele (no Chrome, o do Google).
 * Com internet funcionando, quase sempre é o navegador (Brave, Samsung, Opera não têm o serviço)
 * ou o serviço de voz do Google desativado/desatualizado no Android.
 */
function erroDeRede(): string {
  const online = typeof navigator === "undefined" || navigator.onLine;
  if (!online) return "Sem internet, a voz não funciona neste celular. Digite o registro: ele fica guardado e é enviado depois.";
  switch (navegador()) {
    case "brave":
    case "opera":
    case "samsung":
    case "edge-android":
      return "Este navegador não tem o serviço de voz. Abra o CowLOW no Google Chrome (ou instale o app pelo Chrome) para falar. Enquanto isso, digite abaixo.";
    case "ios":
      return "No iPhone, ative a Siri e o Ditado em Ajustes > Geral > Teclado e tente de novo. Enquanto isso, digite abaixo.";
    default:
      return "O serviço de voz do Google não respondeu. No Android, atualize o app Google e o \"Serviços de fala do Google\" na Play Store e confira se o Chrome tem permissão de microfone. Tente de novo ou digite abaixo.";
  }
}

function mensagemDeErro(codigo: string): string {
  if (codigo === "network") return erroDeRede();
  if (codigo === "service-not-allowed")
    return navegador() === "ios"
      ? "No iPhone, ative a Siri e o Ditado em Ajustes > Geral > Teclado para usar a voz. Enquanto isso, digite abaixo."
      : "O navegador bloqueou o serviço de voz. Use o Google Chrome e permita o microfone para este site.";
  return ERROS[codigo] ?? `Erro no microfone (${codigo}). Tente de novo ou digite abaixo.`;
}

/** Reconhecimento de voz em pt-BR. Sempre há digitação como alternativa. */
export function useVoz(aoTerminar: (texto: string) => void) {
  const [suportado, setSuportado] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [parcial, setParcial] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const rec = useRef<Reconhecedor | null>(null);
  const finalRef = useRef("");
  const cb = useRef(aoTerminar);
  cb.current = aoTerminar;

  useEffect(() => { setSuportado(criarReconhecedor() !== null); }, []);

  const ouvirRef = useRef<(tentativa: number) => void>(() => {});
  const iniciar = useCallback((tentativa: number) => {
    setErro(null);
    let repetir = false;
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setErro("A voz só funciona em site seguro (https). Abra o endereço do app que começa com https://.");
      return;
    }
    const r = criarReconhecedor();
    if (!r) {
      setErro(navegador() === "firefox"
        ? "O Firefox não reconhece voz. Abra o CowLOW no Google Chrome ou digite abaixo."
        : "Este navegador não reconhece voz. Use o Google Chrome ou digite abaixo.");
      return;
    }
    r.lang = "pt-BR";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    finalRef.current = "";
    r.onresult = (e) => {
      let txt = "";
      for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
      setParcial(txt);
      finalRef.current = txt;
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return; // o próprio usuário parou
      // o erro "network" às vezes é passageiro: tenta mais uma vez sozinho antes de avisar
      if (e.error === "network" && tentativa === 0 && navigator.onLine) {
        repetir = true;
        return;
      }
      setErro(mensagemDeErro(e.error));
    };
    r.onend = () => {
      if (repetir) {
        setTimeout(() => ouvirRef.current(tentativa + 1), 250);
        return;
      }
      setOuvindo(false);
      if (finalRef.current.trim()) cb.current(finalRef.current.trim());
    };
    rec.current = r;
    setParcial("");
    setOuvindo(true);
    try {
      r.start();
    } catch {
      setOuvindo(false);
      setErro("Não consegui ligar o microfone. Tente de novo.");
    }
  }, []);
  ouvirRef.current = iniciar;
  const ouvir = useCallback(() => iniciar(0), [iniciar]);

  const parar = useCallback(() => rec.current?.stop(), []);

  return { suportado, ouvindo, parcial, erro, ouvir, parar };
}
