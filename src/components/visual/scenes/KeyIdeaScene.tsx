"use client";

import { SceneFrame } from "@/components/visual/scenes/SceneFrame";
import { motion } from "framer-motion";
import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";
import { sanitizeDisplayLabel } from "@/lib/visual/iconLabels";

type KeyIdeaVisual =
  | Extract<SceneVisual, { type: "keyIdea" }>
  | Extract<SceneVisual, { type: "key_point" }>;

export function KeyIdeaScene({
  visual,
}: {
  visual: KeyIdeaVisual;
  progress?: number;
  playing?: boolean;
  beatIndex?: number;
}) {
  const text = sanitizeDisplayLabel(visual.text) || visual.text;

  const isBigAnswer = /^\s*x\s*=\s*1\s*$/i.test(text.trim());

  return (
    <SceneFrame>
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
        className="flex max-h-full w-full max-w-2xl flex-col items-center justify-center overflow-hidden rounded-3xl border-2 border-sky-100 bg-white px-5 py-6 text-center shadow-lg sm:px-10 sm:py-10"
      >
        {!isBigAnswer ? (
          <div className="mb-3 text-4xl sm:mb-4 sm:text-6xl" aria-hidden>
            {visual.emoji || "💡"}
          </div>
        ) : null}
        <div
          className={
            isBigAnswer
              ? "w-full break-words font-[family-name:var(--font-hand)] text-[clamp(2.5rem,8vw,4.5rem)] font-bold leading-tight text-slate-900 [&_p]:my-0"
              : "scene-label w-full max-h-[55%] overflow-hidden break-words font-semibold text-slate-800 [&_.katex]:max-w-full [&_p]:my-1"
          }
        >
          <TeacherMarkdown content={text} />
        </div>
      </motion.div>
    </SceneFrame>
  );
}
