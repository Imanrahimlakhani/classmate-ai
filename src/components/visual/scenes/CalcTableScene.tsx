"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { cn } from "@/lib/utils";

export function CalcTableScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "calcTable" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const { rows, heading } = visual;
  const shown =
    beatIndex !== undefined
      ? Math.min(rows.length, beatIndex + 1)
      : Math.min(
          rows.length,
          Math.max(1, Math.ceil(progress * rows.length) || 1),
        );

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] flex-col items-center justify-center overflow-hidden px-2">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
        {heading ? (
          <div className="border-b border-slate-100 bg-slate-50 px-3 py-2">
            <p className="truncate text-center text-xs font-semibold text-slate-700">
              {heading}
            </p>
          </div>
        ) : null}
        <ul className="divide-y divide-slate-100">
          {rows.slice(0, shown).map((row, i) => (
            <motion.li
              key={`${row.label}-${i}`}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28 }}
              className={cn(
                "flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm",
                row.emphasize && "bg-sky-50",
              )}
            >
              <span
                className={cn(
                  "truncate text-slate-700",
                  row.emphasize && "font-semibold text-slate-900",
                )}
              >
                {row.label}
              </span>
              <span
                className={cn(
                  "shrink-0 font-[family-name:var(--font-mono)] tabular-nums",
                  row.emphasize
                    ? "text-base font-bold text-[#0284c7]"
                    : "text-slate-800",
                )}
              >
                {row.amount}
              </span>
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  );
}