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
  "not-allowed": "O microfone não foi liberado. Toque no cadeado do navegador e permita o microfone.",
  "no-speech": "Não ouvi nada. Tente de novo, mais perto do celular.",
  network: "O reconhecimento de voz precisa de internet neste celular. Digite o registro: ele fica guardado.",
  "audio-capture": "Não achei o microfone do aparelho.",
};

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

  const ouvir = useCallback(() => {
    setErro(null);
    const r = criarReconhecedor();
    if (!r) {
      setErro("Este navegador não reconhece voz. Use o Chrome no Android ou digite.");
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
    r.onerror = (e) => setErro(ERROS[e.error] ?? `Erro no microfone (${e.error}).`);
    r.onend = () => {
      setOuvindo(false);
      if (finalRef.current.trim()) cb.current(finalRef.current.trim());
    };
    rec.current = r;
    setParcial("");
    setOuvindo(true);
    r.start();
  }, []);

  const parar = useCallback(() => rec.current?.stop(), []);

  return { suportado, ouvindo, parcial, erro, ouvir, parar };
}
