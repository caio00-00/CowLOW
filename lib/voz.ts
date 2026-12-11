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
      return "Este navegador não tem o serviço de voz. Abra o LacZap no Google Chrome (ou instale o app pelo Chrome) para falar. Enquanto isso, digite abaixo.";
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

/** Silêncio, depois da última palavra, que encerra a gravação (o produtor pensa entre uma parte e outra). */
const SILENCIO_MS = 2800;
/** Tempo máximo esperando a primeira palavra. */
const ESPERA_INICIAL_MS = 8000;
/** Limite de segurança para uma gravação. */
const MAXIMO_MS = 60000;

const ehAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

/**
 * Reconhecimento de voz em pt-BR. Sempre há digitação como alternativa.
 * O navegador encerra a escuta na primeira pausa; aqui a escuta é religada até o produtor
 * ficar {@link SILENCIO_MS} em silêncio ou tocar em parar. O texto de cada trecho é somado.
 */
export function useVoz(aoTerminar: (texto: string) => void) {
  const [suportado, setSuportado] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [parcial, setParcial] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const rec = useRef<Reconhecedor | null>(null);
  const acumulado = useRef(""); // trechos já encerrados
  const trecho = useRef(""); // trecho em andamento
  const encerrar = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inicio = useRef(0);
  const teveErro = useRef(false);
  const cb = useRef(aoTerminar);
  cb.current = aoTerminar;

  useEffect(() => { setSuportado(criarReconhecedor() !== null); }, []);
  useEffect(() => () => { encerrar.current = true; rec.current?.abort(); }, []);

  const textoTotal = () => `${acumulado.current} ${trecho.current}`.replace(/\s+/g, " ").trim();

  const finalizar = useCallback(() => {
    encerrar.current = true;
    if (timer.current) clearTimeout(timer.current);
    rec.current?.stop();
  }, []);

  const armarSilencio = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(finalizar, ms);
  }, [finalizar]);

  const ligarTrecho = useRef<() => void>(() => {});
  ligarTrecho.current = () => {
    const r = criarReconhecedor();
    if (!r) return;
    let falhasDeRede = 0;
    r.lang = "pt-BR";
    r.interimResults = true;
    // no Android o modo contínuo repete palavras; lá religamos a cada pausa
    r.continuous = !ehAndroid();
    r.maxAlternatives = 1;
    trecho.current = "";
    r.onresult = (e) => {
      let txt = "";
      for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript;
      trecho.current = txt;
      setParcial(textoTotal());
      armarSilencio(SILENCIO_MS);
    };
    r.onerror = (e) => {
      if (e.error === "aborted" || e.error === "no-speech") return; // pausa: o onend religa ou encerra
      if (e.error === "network" && falhasDeRede === 0 && navigator.onLine) {
        falhasDeRede++; // às vezes é passageiro: o onend religa
        return;
      }
      encerrar.current = true;
      teveErro.current = true;
      setErro(mensagemDeErro(e.error));
    };
    r.onend = () => {
      acumulado.current = textoTotal();
      trecho.current = "";
      const passouDoLimite = Date.now() - inicio.current > MAXIMO_MS;
      if (!encerrar.current && !passouDoLimite) {
        try {
          r.start(); // continua ouvindo depois da pausa
          return;
        } catch {
          /* cai para o encerramento */
        }
      }
      if (timer.current) clearTimeout(timer.current);
      encerrar.current = true;
      setOuvindo(false);
      const final = acumulado.current;
      if (final) cb.current(final);
      else if (!teveErro.current) setErro(mensagemDeErro("no-speech"));
    };
    rec.current = r;
    r.start();
  };

  const ouvir = useCallback(() => {
    setErro(null);
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setErro("A voz só funciona em site seguro (https). Abra o endereço do app que começa com https://.");
      return;
    }
    if (!criarReconhecedor()) {
      setErro(navegador() === "firefox"
        ? "O Firefox não reconhece voz. Abra o LacZap no Google Chrome ou digite abaixo."
        : "Este navegador não reconhece voz. Use o Google Chrome ou digite abaixo.");
      return;
    }
    acumulado.current = "";
    trecho.current = "";
    teveErro.current = false;
    encerrar.current = false;
    inicio.current = Date.now();
    setParcial("");
    setOuvindo(true);
    armarSilencio(ESPERA_INICIAL_MS);
    try {
      ligarTrecho.current();
    } catch {
      encerrar.current = true;
      setOuvindo(false);
      setErro("Não consegui ligar o microfone. Tente de novo.");
    }
  }, [armarSilencio]);

  return { suportado, ouvindo, parcial, erro, ouvir, parar: finalizar };
}
