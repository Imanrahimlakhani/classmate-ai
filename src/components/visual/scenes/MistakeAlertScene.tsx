"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { XCircle, CheckCircle2 } from "lucide-react";

export function MistakeAlertScene({
  visual,
  progress,
}: {
  visual: Extract<SceneVisual, { type: "mistakeAlert" }>;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const showRight = progress >= 0.45;

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] flex-col items-center justify-center gap-3 overflow-hidden px-4 sm:flex-row sm:gap-4">
      <motion.div
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        className="w-full max-w-xs rounded-2xl border border-rose-200 bg-rose-50/90 p-4 shadow-sm"
      >
        <div className="mb-2 flex items-center gap-2 text-rose-600">
          <XCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span className="text-xs font-bold uppercase tracking-wide">
            Wrong
          </span>
        </div>
        <p className="line-clamp-3 text-sm font-medium text-rose-900">
          {visual.wrong}
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 12 }}
        animate={showRight ? { opacity: 1, x: 0 } : { opacity: 0.35, x: 8 }}
        transition={{ delay: 0.15 }}
        className="w-full max-w-xs rounded-2xl border border-sky-200 bg-sky-50/90 p-4 shadow-sm"
      >
        <div className="mb-2 flex items-center gap-2 text-[#0284c7]">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          <span className="text-xs font-bold uppercase tracking-wide">
            Right
          </span>
        </div>
        <p className="line-clamp-3 text-sm font-medium text-slate-800">
          {visual.right}
        </p>
      </motion.div>
    </div>
  );
}