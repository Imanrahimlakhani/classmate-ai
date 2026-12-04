"use client";

import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";

type KeyIdeaVisual =
  | Extract<SceneVisual, { type: "keyIdea" }>
  | Extract<SceneVisual, { type: "key_point" }>;

export function KeyIdeaScene({
  visual,
  progress = 1,
}: {
  visual: KeyIdeaVisual;
  progress?: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const visible = progress > 0.05;

  return (
    <div className="flex aspect-video w-full max-h-[min(56vh,480px)] items-center justify-center overflow-hidden px-4">
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={visible ? { scale: 1, opacity: 1 } : { scale: 0.9, opacity: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
        className="max-w-md rounded-3xl border border-sky-100 bg-white/95 px-6 py-8 text-center shadow-lg sm:px-8"
      >
        <motion.div
          className="mb-3 text-4xl sm:text-5xl"
          aria-hidden
          animate={visible ? { rotate: [0, -8, 8, 0] } : {}}
          transition={{ duration: 0.6 }}
        >
          {visual.emoji || "💡"}
        </motion.div>
        <p className="line-clamp-4 font-[family-name:var(--font-hand)] text-lg sm:text-2xl leading-snug text-slate-800">
          {visual.text}
        </p>
      </motion.div>
    </div>
  );
}