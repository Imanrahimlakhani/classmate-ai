"use client";

import { useMemo, useState } from "react";
import { Lightbulb, Sparkles } from "lucide-react";
import { submitMasteryCheck } from "@/lib/api/client";
import type { CheckQuestion } from "@/lib/schemas/lesson";
import type { DiagnoseResult } from "@/lib/agents/schemas";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";
import { Badge } from "@/components/ui/Badge";
import { MisconceptionCard } from "@/components/lesson/MisconceptionCard";

type PublicCheck = {
  prompt: string;
  conceptFocus?: string;
  hint?: string;
};

type CheckFeedback = {
  isCorrect: boolean;
  feedback: string;
  misconception: string;
  reteach: string;
  masteryStatus: "MASTERED" | "LEARNING" | "STRUGGLING";
  diagnosis?: DiagnoseResult | null;
  nextCheck: PublicCheck | null;
};

const CHECK_CLIENT_TIMEOUT_MS = 15_000;

async function withClientTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out. Tap Retry.`)),
          ms,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface AdaptiveCheckProps {
  lessonId: string;
  initialCheck?: CheckQuestion | null;
}

export function AdaptiveCheck({ lessonId, initialCheck }: AdaptiveCheckProps) {
  const starter = useMemo<PublicCheck | null>(() => {
    if (!initialCheck?.prompt) return null;
    return {
      prompt: initialCheck.prompt,
      conceptFocus: initialCheck.conceptFocus,
      hint: initialCheck.hint || "",
    };
  }, [initialCheck]);

  const [check, setCheck] = useState<PublicCheck | null>(starter);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<CheckFeedback | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [round, setRound] = useState(1);

  if (!check) return null;

  async function onSubmit() {
    const trimmed = answer.trim();
    if (!trimmed || !check) return;
    setLoading(true);
    setError(null);
    try {
      const res = await withClientTimeout(
        submitMasteryCheck(lessonId, trimmed, check.prompt),
        CHECK_CLIENT_TIMEOUT_MS,
        "Quick check",
      );
      setFeedback(res.result);
      if (res.result.isCorrect) {
        setAnswer("");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that answer.");
    } finally {
      setLoading(false);
    }
  }

  function continueWithNext() {
    if (!feedback?.nextCheck?.prompt) return;
    setCheck({
      prompt: feedback.nextCheck.prompt,
      conceptFocus: feedback.nextCheck.conceptFocus,
      hint: feedback.nextCheck.hint || "",
    });
    setFeedback(null);
    setAnswer("");
    setShowHint(false);
    setRound((r) => r + 1);
  }

  const mastered = feedback?.masteryStatus === "MASTERED" && feedback.isCorrect;

  return (
    <Card className="border-primary/20 bg-gradient-to-b from-primary-soft/40 to-surface">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" aria-hidden />
            Quick check
          </CardTitle>
          <p className="text-sm text-foreground-muted mt-1">
            Show you understood — ClassMate will coach you if you slip.
          </p>
        </div>
        <Badge variant="default">Round {round}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {check.conceptFocus ? (
          <p className="text-xs uppercase tracking-wide text-foreground-muted">
            Focus: {check.conceptFocus}
          </p>
        ) : null}

        <div className="rounded-2xl border border-border bg-background/80 px-4 py-3">
          <TeacherMarkdown content={check.prompt} />
        </div>

        {!mastered ? (
          <>
            <Textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type your answer…"
              aria-label="Your answer to the check question"
              disabled={loading}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => void onSubmit()}
                loading={loading}
                disabled={!answer.trim()}
              >
                Check my understanding
              </Button>
              {error ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void onSubmit()}
                  disabled={loading || !answer.trim()}
                >
                  Retry
                </Button>
              ) : null}
              {check.hint ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowHint((v) => !v)}
                >
                  <Lightbulb className="h-4 w-4" aria-hidden />
                  {showHint ? "Hide hint" : "Hint"}
                </Button>
              ) : null}
            </div>
            {showHint && check.hint ? (
              <div className="text-sm text-foreground-muted [&_p]:my-1">
                <TeacherMarkdown content={check.hint} />
              </div>
            ) : null}
          </>
        ) : null}

        {feedback ? (
          <div
            className={`rounded-2xl border px-4 py-4 space-y-3 ${
              feedback.isCorrect
                ? "border-emerald-200 bg-emerald-50"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <p className="text-sm font-medium">
              {feedback.isCorrect ? "Nice — that clicked." : "Almost — let's relearn it."}
            </p>
            <TeacherMarkdown content={feedback.feedback} />
            {!feedback.isCorrect && feedback.diagnosis ? (
              <MisconceptionCard diagnosis={feedback.diagnosis} />
            ) : !feedback.isCorrect && feedback.misconception ? (
              <p className="text-sm text-amber-900">
                Likely mix-up: <strong>{feedback.misconception}</strong>
              </p>
            ) : null}
            {!feedback.isCorrect && feedback.reteach ? (
              <div className="border-t border-amber-200/80 pt-3">
                <p className="text-sm font-medium mb-2">Another way to see it</p>
                <TeacherMarkdown content={feedback.reteach} />
              </div>
            ) : null}
            {!feedback.isCorrect && feedback.nextCheck?.prompt ? (
              <Button type="button" onClick={continueWithNext}>
                Try a new check question
              </Button>
            ) : null}
            {mastered ? (
              <p className="text-sm text-emerald-800">
                You&apos;ve got this concept. You can still ask a follow-up below if
                you want to go deeper.
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
