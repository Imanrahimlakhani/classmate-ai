"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { MisconceptionCard } from "@/components/lesson/MisconceptionCard";
import { TeachBackCard } from "@/components/lesson/TeachBackCard";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";
import {
  submitGuideAction,
  type GuideActionResponse,
} from "@/lib/api/client";
import type { DiagnoseResult, GuideState, GuideStep } from "@/lib/agents/schemas";
import { cn } from "@/lib/utils";

export function GuideStepper({
  lessonId,
  intro,
  steps,
  keyIdeas,
  initialState,
  language = "en",
  finalAnswer,
  className,
}: {
  lessonId: string;
  intro: string;
  steps: GuideStep[];
  keyIdeas: string[];
  initialState?: GuideState | null;
  language?: "en" | "ur";
  finalAnswer?: string;
  className?: string;
}) {
  const [guideState, setGuideState] = useState<GuideState>(
    () =>
      initialState || {
        currentStepIndex: 0,
        stepsProgress: steps.map((s, i) => ({
          stepId: s.id,
          status: i === 0 ? "active" : "pending",
          attempts: 0,
        })),
        completed: false,
        teachBackDone: false,
      },
  );
  const [attempt, setAttempt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<DiagnoseResult | null>(null);
  const [revealed, setRevealed] = useState<{
    expected: string;
    explanation: string;
  } | null>(null);
  const [altExplain, setAltExplain] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);

  const mic = useSpeechDictation({
    lang: language,
    value: attempt,
    onChange: setAttempt,
  });

  const idx = Math.min(guideState.currentStepIndex, steps.length - 1);
  const step = steps[idx];
  const completed = guideState.completed || idx >= steps.length;

  const progressLabel = useMemo(
    () => `Step ${Math.min(idx + 1, steps.length)} of ${steps.length}`,
    [idx, steps.length],
  );

  async function run(action: "attempt" | "hint" | "reveal" | "reexplain", hintLevel?: 1 | 2) {
    if (!step) return;
    setLoading(true);
    setError(null);
    try {
      const res: GuideActionResponse = await submitGuideAction(lessonId, {
        action,
        attempt: action === "attempt" ? attempt : undefined,
        hintLevel,
      });
      if (res.guideState) setGuideState(res.guideState);
      if (res.hint) setHint(res.hint);
      if (res.diagnosis) setDiagnosis(res.diagnosis);
      else if (res.evaluation?.correct) setDiagnosis(null);
      if (res.revealed) {
        setRevealed(res.revealed);
        setCelebration("Here's that step — read it, then keep going.");
      }
      if (res.evaluation?.correct) {
        setAttempt("");
        setHint(null);
        setRevealed(null);
        setAltExplain(null);
        setCelebration(
          res.completed
            ? language === "ur"
              ? "Bohat acha! You finished every step."
              : "Nice work — you finished every step!"
            : language === "ur"
              ? "Shabash! Next step unlocked."
              : "Great — next step unlocked!",
        );
      }
      if (res.content) {
        setAltExplain(`${res.opener || ""}\n\n${res.content}`.trim());
      }
      if (res.hintSuggestion && !res.evaluation?.correct) {
        setHint(res.hintSuggestion);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  if (!step && !completed) {
    return (
      <p className="text-sm text-foreground-muted">No guide steps available.</p>
    );
  }

  return (
    <div className={cn("space-y-4", className)}>
      <div className="rounded-2xl border border-border bg-surface px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
          Guide mode · {progressLabel}
        </p>
        <div className="mt-2 prose-lesson text-sm">
          <TeacherMarkdown content={intro} />
        </div>
      </div>

      {celebration ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">
          {celebration}
        </p>
      ) : null}

      {!guideState.completed && step ? (
        <div className="rounded-2xl border border-border bg-surface px-4 py-4 space-y-3">
          <div className="text-base font-semibold prose-lesson">
            <TeacherMarkdown content={step.goal} />
          </div>
          {altExplain ? (
            <div className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-950">
              <TeacherMarkdown content={altExplain} />
            </div>
          ) : null}
          {hint ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800 prose-lesson">
              <p className="font-medium mb-1">Hint</p>
              <TeacherMarkdown content={hint} />
            </div>
          ) : null}
          {diagnosis ? <MisconceptionCard diagnosis={diagnosis} /> : null}
          {revealed ? (
            <div className="rounded-xl border border-border bg-background px-3 py-2 text-sm">
              <p className="font-medium">Shown step</p>
              <TeacherMarkdown
                content={`${revealed.expected}\n\n${revealed.explanation}`}
              />
            </div>
          ) : null}

          <div className="flex gap-2">
            <Textarea
              value={attempt}
              onChange={(e) => setAttempt(e.target.value)}
              rows={3}
              placeholder="Your next step…"
              className="flex-1"
              disabled={loading}
            />
            <MicDictateButton
              listening={mic.listening}
              supported={mic.supported}
              onToggle={mic.toggle}
            />
          </div>

          {error ? (
            <p className="text-sm text-red-600 rounded-xl bg-red-50 border border-red-100 px-3 py-2">
              {error.trim().startsWith("{") || error.includes('"error"')
                ? "Couldn't check that step. Tap Retry in a moment."
                : error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={loading || !attempt.trim()}
              onClick={() => void run("attempt")}
            >
              {loading ? "Checking…" : "Check my step"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => void run("hint", 1)}
            >
              Hint
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => void run("reveal")}
            >
              Show step
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={loading}
              onClick={() => void run("reexplain")}
            >
              Explain differently
            </Button>
          </div>
        </div>
      ) : null}

      {guideState.completed ? (
        <div className="space-y-4">
          {finalAnswer ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Final answer
              </p>
              <div className="mt-1 text-sm">
                <TeacherMarkdown content={finalAnswer} />
              </div>
            </div>
          ) : null}
          {!guideState.teachBackDone ? (
            <TeachBackCard
              lessonId={lessonId}
              keyIdeas={keyIdeas}
              language={language}
              onDone={() =>
                setGuideState((s) => ({ ...s, teachBackDone: true }))
              }
            />
          ) : (
            <p className="text-sm font-medium text-emerald-800">
              Teach-back complete — your teacher remembered this.
            </p>
          )}
        </div>
      ) : null}

      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => {
          const st =
            guideState.stepsProgress.find((p) => p.stepId === s.id)?.status ||
            (i < idx ? "completed" : i === idx ? "active" : "pending");
          return (
            <li
              key={s.id}
              className={cn(
                "rounded-full px-2.5 py-1 text-xs font-medium",
                st === "completed" || st === "revealed"
                  ? "bg-emerald-100 text-emerald-900"
                  : st === "active"
                    ? "bg-accent/15 text-foreground"
                    : "bg-slate-100 text-slate-500",
              )}
            >
              {i + 1}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
