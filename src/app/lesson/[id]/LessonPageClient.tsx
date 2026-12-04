"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGate } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/app/AppShell";
import { LessonView } from "@/components/lesson/LessonView";
import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";
import { useAuth } from "@/components/providers/AuthProvider";
import { ApiError, getLesson, type LessonDetailResponse } from "@/lib/api/client";

export function LessonPageClient({ lessonId }: { lessonId: string }) {
  const searchParams = useSearchParams();
  const autoStartVisual = searchParams.get("visual") === "1";
  const seedGenerationId = searchParams.get("gid") || undefined;
  const { user, loading: authLoading } = useAuth();

  const [lesson, setLesson] = useState<LessonDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const data = await getLesson(lessonId);
        if (!cancelled) setLesson(data);
      } catch (err) {
        if (cancelled) return;
        // Auth race: retry once after a short wait instead of flashing "Not signed in".
        if (err instanceof ApiError && err.status === 401) {
          await new Promise((r) => setTimeout(r, 400));
          try {
            const data = await getLesson(lessonId);
            if (!cancelled) setLesson(data);
            return;
          } catch (retryErr) {
            if (!cancelled) {
              setError(
                retryErr instanceof Error
                  ? retryErr.message
                  : "Lesson not found",
              );
            }
            return;
          }
        }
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
  }, [lessonId, user, authLoading]);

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
          {authLoading || loading ? (
            <TeacherPrepStage
              phase={autoStartVisual ? "planning" : "explaining"}
              progressPct={40}
              progressLabel={
                autoStartVisual
                  ? "Opening your visual lesson…"
                  : "Opening your lesson…"
              }
              language="en"
              subject={autoStartVisual ? "Visual lesson" : "Lesson"}
              questionPreview="Getting the chalkboard ready…"
            />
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
