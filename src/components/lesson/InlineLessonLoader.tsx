"use client";

import { useEffect, useState } from "react";
import { LessonView } from "@/components/lesson/LessonView";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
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

  useEffect(() => {
    let cancelled = false;
    setLesson(null);
    setError(null);
    void getLesson(lessonId)
      .then((data) => {
        if (!cancelled) setLesson(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load lesson");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  if (error) {
    return (
      <p className="text-sm text-danger" role="alert">
        {error}
      </p>
    );
  }
  if (!lesson) {
    return (
      <AuthLoadingSkeleton
        label={
          autoStartVisual
            ? "Opening your visual lesson"
            : "Opening your lesson"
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
