"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SpeechLang = "en" | "ur";

function speechLocale(lang: SpeechLang): string {
  return lang === "ur" ? "ur-PK" : "en-US";
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechDictationSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

function pickBestAlternative(result: SpeechRecognitionResultLike): string {
  let best = result[0]?.transcript || "";
  let bestConfidence = result[0]?.confidence ?? 0;
  for (let i = 1; i < result.length; i++) {
    const alt = result[i];
    if ((alt?.confidence ?? 0) > bestConfidence) {
      bestConfidence = alt.confidence ?? 0;
      best = alt.transcript || best;
    }
  }
  return best;
}

function joinTranscript(base: string, addition: string): string {
  const a = base.trimEnd();
  const b = addition.trim();
  if (!b) return a;
  if (!a) return b;
  // Avoid double spaces; add space if needed
  const needsSpace = !/\s$/.test(a) && !/^[.,!?;:]/.test(b);
  return needsSpace ? `${a} ${b}` : `${a}${b}`;
}

export type UseSpeechDictationOptions = {
  lang: SpeechLang;
  /** Current committed text in the input (used as base when starting). */
  value: string;
  onChange: (next: string) => void;
};

export function useSpeechDictation({
  lang,
  value,
  onChange,
}: UseSpeechDictationOptions) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantListenRef = useRef(false);
  const baseRef = useRef(value);
  const finalsRef = useRef("");
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const langRef = useRef(lang);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    setSupported(isSpeechDictationSupported());
  }, []);

  const stop = useCallback(() => {
    wantListenRef.current = false;
    setListening(false);
    setInterim("");
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        "Voice typing needs Chrome, Edge, or Safari. Please type instead.",
      );
      return;
    }

    setError(null);
    // Stop any previous session cleanly
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const recognition = new Ctor();
    recognition.lang = speechLocale(langRef.current);
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    baseRef.current = valueRef.current;
    finalsRef.current = "";
    wantListenRef.current = true;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setListening(true);
      setError(null);
    };

    recognition.onresult = (event) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = pickBestAlternative(result);
        if (result.isFinal) finalChunk += text;
        else interimChunk += text;
      }

      if (finalChunk) {
        finalsRef.current = joinTranscript(finalsRef.current, finalChunk);
        const next = joinTranscript(baseRef.current, finalsRef.current);
        onChangeRef.current(next);
      }
      setInterim(interimChunk.trim());
    };

    recognition.onerror = (event) => {
      const code = event.error;
      if (code === "aborted" || code === "no-speech") {
        // no-speech is common between phrases; keep listening if user still wants it
        if (code === "no-speech" && wantListenRef.current) return;
        return;
      }
      if (code === "not-allowed") {
        setError("Microphone permission blocked. Allow mic access and try again.");
        wantListenRef.current = false;
        setListening(false);
        return;
      }
      if (code === "network") {
        setError("Speech service network error. Check your connection.");
        return;
      }
      setError(`Voice typing error: ${code}`);
    };

    recognition.onend = () => {
      // Chrome ends after pauses — auto-restart while user still wants listening
      if (wantListenRef.current) {
        try {
          baseRef.current = valueRef.current;
          finalsRef.current = "";
          setInterim("");
          recognition.lang = speechLocale(langRef.current);
          recognition.start();
          return;
        } catch {
          wantListenRef.current = false;
          setListening(false);
          setInterim("");
          recognitionRef.current = null;
          return;
        }
      }
      setListening(false);
      setInterim("");
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setError("Could not start the microphone. Try again.");
      wantListenRef.current = false;
      setListening(false);
    }
  }, []);

  const toggle = useCallback(() => {
    if (listening || wantListenRef.current) stop();
    else start();
  }, [listening, start, stop]);

  // Stop on unmount
  useEffect(() => () => stop(), [stop]);

  // If language changes mid-listen, restart with new locale
  useEffect(() => {
    if (!listening) return;
    wantListenRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore — onend will restart with updated langRef
    }
  }, [lang, listening]);

  const livePreview = interim
    ? joinTranscript(valueRef.current, interim)
    : null;

  return {
    supported,
    listening,
    interim,
    livePreview,
    error,
    start,
    stop,
    toggle,
  };
}
