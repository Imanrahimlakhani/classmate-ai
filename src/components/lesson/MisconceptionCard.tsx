"use client";

import type { DiagnoseResult } from "@/lib/agents/schemas";
import { cn } from "@/lib/utils";

export function MisconceptionCard({
  diagnosis,
  className,
}: {
  diagnosis: DiagnoseResult;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-amber-950",
        className,
      )}
      role="status"
    >
      <p className="text-sm font-semibold tracking-tight">
        {diagnosis.encouragement}
      </p>
      <p className="mt-2 text-sm">
        <span className="font-medium">What happened: </span>
        {diagnosis.whatTheyDid}
      </p>
      <p className="mt-1.5 text-sm">
        <span className="font-medium">Better way: </span>
        {diagnosis.fix}
      </p>
      {diagnosis.whyItsWrong ? (
        <p className="mt-1.5 text-sm text-amber-900/90">{diagnosis.whyItsWrong}</p>
      ) : null}
      {diagnosis.repeatNote ? (
        <p className="mt-2 text-sm font-medium text-amber-900">
          {diagnosis.repeatNote}
        </p>
      ) : null}
      {diagnosis.similarQuestion?.question ? (
        <div className="mt-3 rounded-lg border border-amber-200/80 bg-white/70 px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
            Try a similar one
          </p>
          <p className="mt-1 text-sm">{diagnosis.similarQuestion.question}</p>
        </div>
      ) : null}
    </div>
  );
}
