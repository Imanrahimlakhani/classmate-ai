"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

function stripForSpeech(input: string): string {
  return input
    .replace(/\$\$[\s\S]+?\$\$/g, " ")
    .replace(/\$[^$\n]+\$/g, " ")
    .replace(/\\\([\s\S]+?\\\)/g, " ")
    .replace(/\\\[[\s\S]+?\\\]/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_`>~\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function ListenButton({
  text,
  lang = "en",
  label = "Listen",
  className,
}: {
  text: string;
  lang?: "en" | "ur";
  label?: string;
  className?: string;
}) {
  const [speaking, setSpeaking] = useState(false);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const supported =
    typeof window !== "undefined" && Boolean(window.speechSynthesis);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

  if (!supported) return null;

  const clean = stripForSpeech(text);
  if (!clean) return null;

  function stop() {
    window.speechSynthesis.cancel();
    setSpeaking(false);
    utterRef.current = null;
  }

  function start() {
    stop();
    const utter = new SpeechSynthesisUtterance(clean.slice(0, 3500));
    utter.lang = lang === "ur" ? "ur-PK" : "en-US";
    utter.rate = 0.95;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    utterRef.current = utter;
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className={className}
      onClick={() => (speaking ? stop() : start())}
      aria-pressed={speaking}
    >
      {speaking ? (
        <Pause className="h-4 w-4" aria-hidden />
      ) : (
        <Volume2 className="h-4 w-4" aria-hidden />
      )}
      {speaking ? "Stop" : label}
    </Button>
  );
}
