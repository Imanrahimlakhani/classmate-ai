"use client";

import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function VoiceButton({
  listening,
  supported = true,
  disabled,
  onToggle,
  className,
}: {
  listening: boolean;
  supported?: boolean;
  disabled?: boolean;
  onToggle: () => void;
  className?: string;
}) {
  if (!supported) {
    return (
      <button
        type="button"
        disabled
        title="Voice typing is not supported in this browser. Use Chrome or Edge."
        className={cn(
          "inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-border text-foreground-muted opacity-50",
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
      className={cn(
        "relative inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border transition-colors",
        listening
          ? "border-accent bg-accent-soft text-accent"
          : "border-border bg-surface text-foreground hover:border-border-strong",
        disabled && "opacity-50 pointer-events-none",
        className,
      )}
    >
      {listening ? (
        <span
          className="absolute inset-0 rounded-[var(--radius-control)] animate-ping bg-accent/25"
          aria-hidden
        />
      ) : null}
      <Mic className="relative h-4 w-4" aria-hidden />
    </button>
  );
}
