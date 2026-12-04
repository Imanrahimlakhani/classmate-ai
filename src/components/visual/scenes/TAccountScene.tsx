"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

export function TAccountScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "tAccount" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const maxRows = Math.max(visual.debits.length, visual.credits.length);
  const filled =
    beatIndex !== undefined
      ? Math.min(maxRows, beatIndex + 1)
      : Math.max(1, Math.ceil(progress * maxRows) || 1);

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] items-center justify-center overflow-hidden px-2">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-slate-300 bg-white shadow-md">
        <div className="border-b-2 border-slate-300 bg-slate-50 px-3 py-2 text-center">
          <p className="truncate text-sm font-bold text-slate-800">
            {visual.title}
          </p>
        </div>
        <div className="grid grid-cols-2 divide-x-2 divide-slate-300">
          <div className="min-h-[120px] p-2">
            <p className="mb-2 text-center text-[10px] font-bold uppercase tracking-wide text-[#0284c7]">
              Dr
            </p>
            <ul className="space-y-1.5">
              {visual.debits.slice(0, filled).map((entry, i) => (
                <motion.li
                  key={`dr-${entry.label}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-between gap-1 text-[11px] sm:text-xs"
                >
                  <span className="truncate text-slate-700">{entry.label}</span>
                  <span className="shrink-0 font-[family-name:var(--font-mono)] tabular-nums text-slate-900">
                    {entry.amount}
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>
          <div className="min-h-[120px] p-2">
            <p className="mb-2 text-center text-[10px] font-bold uppercase tracking-wide text-[#f43f5e]">
              Cr
            </p>
            <ul className="space-y-1.5">
              {visual.credits.slice(0, filled).map((entry, i) => (
                <motion.li
                  key={`cr-${entry.label}-${i}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-between gap-1 text-[11px] sm:text-xs"
                >
                  <span className="truncate text-slate-700">{entry.label}</span>
                  <span className="shrink-0 font-[family-name:var(--font-mono)] tabular-nums text-slate-900">
                    {entry.amount}
                  </span>
                </motion.li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}