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

  return (
    <SceneFrame>
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 16 }}
        className="w-full max-w-2xl rounded-3xl border-2 border-sky-100 bg-white px-6 py-8 text-center shadow-lg sm:px-10 sm:py-10"
      >
        <div className="mb-4 text-5xl sm:text-6xl" aria-hidden>
          {visual.emoji || "💡"}
        </div>
        <div className="scene-label font-semibold text-slate-800 [&_p]:my-1">
          <TeacherMarkdown content={text} />
        </div>
      </motion.div>
    </SceneFrame>
  );
}
