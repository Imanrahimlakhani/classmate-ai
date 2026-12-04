"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGate } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/app/AppShell";
import { LessonView } from "@/components/lesson/LessonView";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
import { getLesson, type LessonDetailResponse } from "@/lib/api/client";

export function LessonPageClient({ lessonId }: { lessonId: string }) {
  const searchParams = useSearchParams();
  const autoStartVisual = searchParams.get("visual") === "1";
  const seedGenerationId = searchParams.get("gid") || undefined;

  const [lesson, setLesson] = useState<LessonDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getLesson(lessonId);
        if (!cancelled) setLesson(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Lesson not found");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  return (
    <AuthGate>
      <AppShell>
        <div className="mx-auto w-full max-w-[1100px] px-4 sm:px-6 py-6 sm:py-8 pb-20">
          <div className="mb-4 flex items-center justify-between gap-3">
            <Link
              href="/learning"
              className="text-sm font-medium text-foreground-muted hover:text-foreground"
            >
              ← My Learning
            </Link>
            <Link
              href="/app"
              className="text-sm font-medium text-primary"
            >
              Ask another
            </Link>
          </div>
          {loading ? (
            <AuthLoadingSkeleton label="Loading lesson" />
          ) : error || !lesson ? (
            <p className="text-center text-foreground-muted" role="alert">
              {error ?? "This lesson could not be loaded."}
            </p>
          ) : (
            <LessonView
              lessonId={lessonId}
              initial={lesson}
              autoStartVisual={autoStartVisual}
              seedGenerationId={seedGenerationId}
            />
          )}
        </div>
      </AppShell>
    </AuthGate>
  );
}
