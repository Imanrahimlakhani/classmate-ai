"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { VerificationBadge } from "@/components/lesson/VerificationBadge";
import type { VerificationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function VerificationPanel({
  status,
  report,
  className,
}: {
  status: VerificationStatus | string;
  report?: {
    items: Array<{ label: string; ok: boolean }>;
    summary?: string;
  } | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const items = report?.items || [];

  return (
    <div className={cn("space-y-2", className)}>
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <VerificationBadge status={status} />
        {items.length ? (
          <ChevronDown
            className={cn(
              "h-4 w-4 text-foreground-muted transition-transform",
              open && "rotate-180",
            )}
            aria-hidden
          />
        ) : null}
      </button>
      {open && items.length ? (
        <div className="rounded-xl border border-border bg-surface/80 px-3 py-3 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground-muted">
            How we checked
          </p>
          <ul className="space-y-1.5">
            {items.map((item) => (
              <li key={item.label} className="flex items-start gap-2">
                <CheckCircle2
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    item.ok ? "text-emerald-600" : "text-amber-600",
                  )}
                  aria-hidden
                />
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
          {report?.summary ? (
            <p className="mt-2 text-xs text-foreground-muted">{report.summary}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
