"use client";

import { Loader2 } from "lucide-react";
import { TeacherMark } from "@/components/brand/TeacherMark";

/**
 * Lightweight page/auth transition loader.
 * Heavy TeacherPrepStage is reserved for actual lesson generation — not route switches.
 */
export function AuthLoadingSkeleton({
  label = "Loading…",
}: {
  label?: string;
}) {
  return (
    <div
      className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface/90 px-5 py-4 shadow-sm">
        <TeacherMark size={36} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">ClassMate AI</p>
          <p className="text-xs text-foreground-muted">{label}</p>
        </div>
        <Loader2
          className="h-4 w-4 shrink-0 animate-spin text-primary"
          aria-hidden
        />
      </div>
    </div>
  );
}
