"use client";

import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MicDictateButtonProps {
  listening: boolean;
  supported: boolean;
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
}

export function MicDictateButton({
  listening,
  supported,
  disabled,
  onToggle,
  className,
}: MicDictateButtonProps) {
  if (!supported) {
    return (
      <button
        type="button"
        disabled
        title="Voice typing is not supported in this browser. Use Chrome or Edge."
        className={cn(
          "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-foreground-muted opacity-50",
          className,
        )}
        aria-label="Voice typing unavailable"
      >
        <MicOff className="h-4 w-4" aria-hidden />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={listening}
      aria-label={listening ? "Stop voice typing" : "Start voice typing"}
      title={listening ? "Listening — click to stop" : "Speak your question"}
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors",
        listening
          ? "border-red-300 bg-red-50 text-red-600"
          : "border-border bg-surface text-foreground hover:border-primary/40 hover:bg-primary-soft/40",
        disabled && "opacity-50 pointer-events-none",
        className,
      )}
    >
      {listening ? (
        <>
          <span className="absolute inset-0 rounded-xl animate-ping bg-red-400/20" />
          <Mic className="relative h-4 w-4" aria-hidden />
        </>
      ) : (
        <Mic className="h-4 w-4" aria-hidden />
      )}
    </button>
  );
}
