"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

export function KeyPointScene({
  visual,
}: {
  visual: Extract<SceneVisual, { type: "key_point" }>;
}) {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
        className="max-w-lg rounded-3xl bg-white/95 px-8 py-10 text-center shadow-lg border border-amber-100"
      >
        <div className="text-5xl mb-4" aria-hidden>
          {visual.emoji || "💡"}
        </div>
        <p className="font-[family-name:var(--font-hand)] text-2xl sm:text-3xl text-slate-800 leading-snug">
          {visual.text}
        </p>
      </motion.div>
    </div>
  );
}
