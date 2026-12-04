"use client";

import { useEffect, useState } from "react";
import { LessonView } from "@/components/lesson/LessonView";
import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";
import { getLesson, type LessonDetailResponse } from "@/lib/api/client";

export function InlineLessonLoader({
  lessonId,
  autoStartVisual,
  seedGenerationId,
}: {
  lessonId: string;
  autoStartVisual?: boolean;
  seedGenerationId?: string;
}) {
  const [lesson, setLesson] = useState<LessonDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pct, setPct] = useState(8);

  useEffect(() => {
    let cancelled = false;
    setLesson(null);
    setError(null);
    setPct(8);
    const bump = window.setInterval(() => {
      setPct((p) => Math.min(86, Math.max(p, p + 6)));
    }, 350);
    void getLesson(lessonId)
      .then((data) => {
        if (!cancelled) {
          setPct(100);
          setLesson(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load lesson");
        }
      })
      .finally(() => clearInterval(bump));
    return () => {
      cancelled = true;
      clearInterval(bump);
    };
  }, [lessonId]);

  if (error) {
    return (
      <TeacherPrepStage
        phase="failed"
        progressPct={0}
        error={error}
        language="en"
      />
    );
  }

  if (!lesson) {
    return (
      <TeacherPrepStage
        phase={autoStartVisual ? "planning" : "explaining"}
        progressPct={pct}
        progressLabel={
          autoStartVisual
            ? "Opening your visual lesson…"
            : "Opening your lesson…"
        }
        language="en"
        subject={autoStartVisual ? "Visual lesson" : "Lesson"}
        questionPreview={
          autoStartVisual
            ? "Warming up the chalkboard for your explainer…"
            : "Getting your notes ready…"
        }
      />
    );
  }

  return (
    <LessonView
      lessonId={lessonId}
      initial={lesson}
      autoStartVisual={autoStartVisual}
      seedGenerationId={seedGenerationId}
    />
  );
}
