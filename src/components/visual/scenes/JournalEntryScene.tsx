"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

export function JournalEntryScene({
  visual,
  progress,
  beatIndex,
}: {
  visual: Extract<SceneVisual, { type: "journalEntry" }>;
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
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] flex-col justify-center overflow-hidden px-1 sm:px-3">
      {heading ? (
        <p className="mb-2 text-center text-sm font-semibold text-slate-700 truncate">
          {heading}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-sm">
        <table className="w-full table-fixed text-left text-[10px] sm:text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <th className="w-[14%] px-1.5 py-1.5 font-semibold">Date</th>
              <th className="w-[36%] px-1.5 py-1.5 font-semibold">Particulars</th>
              <th className="w-[10%] px-1 py-1.5 font-semibold text-center">L.F.</th>
              <th className="w-[20%] px-1.5 py-1.5 font-semibold text-right">Dr</th>
              <th className="w-[20%] px-1.5 py-1.5 font-semibold text-right">Cr</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row, i) => (
              <motion.tr
                key={`${row.particulars}-${i}`}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: i * 0.05 }}
                className="border-b border-slate-100 last:border-0"
              >
                <td className="truncate px-1.5 py-1.5 text-slate-500 tabular-nums">
                  {row.date || "—"}
                </td>
                <td className="truncate px-1.5 py-1.5 font-medium text-slate-800">
                  {row.particulars}
                </td>
                <td className="truncate px-1 py-1.5 text-center text-slate-500">
                  {row.lf || "—"}
                </td>
                <td className="truncate px-1.5 py-1.5 text-right font-[family-name:var(--font-mono)] tabular-nums text-[#0284c7]">
                  {row.debit || ""}
                </td>
                <td className="truncate px-1.5 py-1.5 text-right font-[family-name:var(--font-mono)] tabular-nums text-[#f43f5e]">
                  {row.credit || ""}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}