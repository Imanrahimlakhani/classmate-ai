"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Logo } from "@/components/brand/Logo";
import { AuthGate } from "@/components/auth/AuthGate";
import { LessonView } from "@/components/lesson/LessonView";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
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
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-surface">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Logo href="/dashboard" size="sm" />
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                Dashboard
              </Button>
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 pb-16">
          {loading ? (
            <LessonLoading />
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
        </main>
      </div>
    </AuthGate>
  );
}

function LessonLoading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner label="Loading lesson" />
    </div>
  );
}
