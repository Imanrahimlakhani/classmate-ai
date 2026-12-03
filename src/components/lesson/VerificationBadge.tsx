"use client";

import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react";
import type { VerificationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const COPY: Record<
  VerificationStatus,
  { label: string; hint: string; className: string; Icon: typeof CheckCircle2 }
> = {
  VERIFIED: {
    label: "Answer checked",
    hint: "We double-checked the working with calculation tools.",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Icon: CheckCircle2,
  },
  PARTIALLY_VERIFIED: {
    label: "Partly checked",
    hint: "Some steps were checked; review carefully.",
    className: "bg-amber-50 text-amber-900 border-amber-200",
    Icon: AlertTriangle,
  },
  NEEDS_CLARIFICATION: {
    label: "Needs a clearer question",
    hint: "Please retake or rephrase so we can be sure.",
    className: "bg-orange-50 text-orange-900 border-orange-200",
    Icon: HelpCircle,
  },
  UNVERIFIED: {
    label: "Not fully verified",
    hint: "Treat this as a guided explanation and double-check important results.",
    className: "bg-slate-50 text-slate-700 border-slate-200",
    Icon: AlertTriangle,
  },
};

export function VerificationBadge({
  status,
}: {
  status: VerificationStatus | string;
}) {
  const key = (
    ["VERIFIED", "PARTIALLY_VERIFIED", "NEEDS_CLARIFICATION", "UNVERIFIED"].includes(
      status,
    )
      ? status
      : "UNVERIFIED"
  ) as VerificationStatus;
  const item = COPY[key];
  const Icon = item.Icon;

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
        item.className,
      )}
      title={item.hint}
    >
      <Icon className="h-4 w-4" aria-hidden />
      <span className="font-medium">{item.label}</span>
      {key === "VERIFIED" ? <span aria-hidden>✓</span> : null}
    </div>
  );
}
