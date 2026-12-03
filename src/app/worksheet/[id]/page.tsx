"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { AuthGate } from "@/components/auth/AuthGate";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import {
  getWorksheet,
  solveWorksheetQuestion,
  type WorksheetSummary,
} from "@/lib/api/client";
import { useAuth } from "@/components/providers/AuthProvider";
import { cn } from "@/lib/utils";

export default function WorksheetPage() {
  const params = useParams<{ id: string }>();
  const worksheetId = params.id;
  const router = useRouter();
  const { preferredLanguage } = useAuth();
  const [worksheet, setWorksheet] = useState<WorksheetSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [solvingId, setSolvingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getWorksheet(worksheetId);
      setWorksheet(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load worksheet.");
    } finally {
      setLoading(false);
    }
  }, [worksheetId]);

  useEffect(() => {
    void load();
  }, [load]);

  const progress = useMemo(() => {
    const total = worksheet?.questions.length ?? 0;
    const done =
      worksheet?.questions.filter((q) => q.status === "completed").length ?? 0;
    return { total, done };
  }, [worksheet]);

  async function solveQuestion(questionId: string, reopenLessonId?: string) {
    if (reopenLessonId) {
      router.push(`/lesson/${reopenLessonId}`);
      return;
    }
    setSolvingId(questionId);
    setError(null);
    try {
      const res = await solveWorksheetQuestion({
        worksheetId,
        questionId,
        explanationMode: "written",
        language: preferredLanguage,
      });
      router.push(`/lesson/${res.lessonId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start that question.");
      await load();
    } finally {
      setSolvingId(null);
    }
  }

  return (
    <AuthGate>
      <div className="min-h-screen bg-background">
        <header className="border-b border-border bg-surface sticky top-0 z-20">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Logo href="/dashboard" size="sm" />
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                Dashboard
              </Button>
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 space-y-6 pb-16">
          {loading ? (
            <Spinner className="py-16" label="Loading worksheet" />
          ) : !worksheet ? (
            <p className="text-sm text-red-600" role="alert">
              {error || "Worksheet not found."}
            </p>
          ) : (
            <>
              <div>
                <p className="text-sm text-foreground-muted">
                  {worksheet.subject} · scanned worksheet
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-1">
                  {worksheet.title}
                </h1>
                <p className="mt-2 text-sm text-foreground-muted">
                  Pick a question to learn. ClassMate tracks what you finish.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Badge variant="default">
                    {progress.done}/{progress.total} completed
                  </Badge>
                  <div
                    className="h-2 flex-1 min-w-[120px] max-w-xs rounded-full bg-border overflow-hidden"
                    aria-hidden
                  >
                    <div
                      className="h-full bg-primary transition-all"
                      style={{
                        width: `${
                          progress.total
                            ? Math.round((progress.done / progress.total) * 100)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Questions on this page</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {worksheet.questions.map((q) => {
                    const busy = solvingId === q.id;
                    return (
                      <div
                        key={q.id}
                        className={cn(
                          "rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3",
                          q.status === "completed"
                            ? "border-emerald-200 bg-emerald-50/50"
                            : "border-border bg-surface",
                        )}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {q.status === "completed" ? (
                            <CheckCircle2
                              className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5"
                              aria-hidden
                            />
                          ) : q.status === "in_progress" || busy ? (
                            <Loader2
                              className="h-5 w-5 text-primary shrink-0 mt-0.5 animate-spin"
                              aria-hidden
                            />
                          ) : (
                            <Circle
                              className="h-5 w-5 text-foreground-muted shrink-0 mt-0.5"
                              aria-hidden
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold">
                              {q.label}
                              <span className="ml-2 text-xs font-medium text-foreground-muted">
                                {q.status.replace("_", " ")}
                              </span>
                            </p>
                            <p className="text-sm text-foreground mt-1 line-clamp-3">
                              {q.prompt}
                            </p>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant={q.status === "completed" ? "secondary" : "primary"}
                          loading={busy}
                          disabled={Boolean(solvingId) && !busy}
                          onClick={() =>
                            void solveQuestion(
                              q.id,
                              q.status === "completed" ? q.lessonId : undefined,
                            )
                          }
                        >
                          {q.status === "completed" ? "Open lesson" : "Teach me this"}
                        </Button>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {error ? (
                <p className="text-sm text-red-600" role="alert">
                  {error}
                </p>
              ) : null}
            </>
          )}
        </main>
      </div>
    </AuthGate>
  );
}
