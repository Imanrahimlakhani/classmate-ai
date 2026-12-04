"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { submitTeachBack } from "@/lib/api/client";
import type { TeachBackResult } from "@/lib/agents/schemas";
import { cn } from "@/lib/utils";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";

export function TeachBackCard({
  lessonId,
  keyIdeas,
  language = "en",
  onDone,
  className,
}: {
  lessonId: string;
  keyIdeas: string[];
  language?: "en" | "ur";
  onDone?: (result: TeachBackResult) => void;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TeachBackResult | null>(null);
  const mic = useSpeechDictation({
    lang: language,
    value: text,
    onChange: setText,
  });

  async function submit() {
    setLoading(true);
    setError(null);
    try {
      const res = await submitTeachBack(lessonId, text);
      setResult(res.result);
      onDone?.(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not grade teach-back.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface px-4 py-4 sm:px-5",
        className,
      )}
    >
      <h3 className="text-base font-semibold tracking-tight text-foreground">
        Teach it back
      </h3>
      <p className="mt-1 text-sm text-foreground-muted">
        Explain the idea in your own words — like you&apos;re teaching a friend.
      </p>
      {keyIdeas.length ? (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-foreground-muted">
          {keyIdeas.slice(0, 5).map((idea) => (
            <li key={idea} className="[&_p]:my-0">
              <TeacherMarkdown content={idea} />
            </li>
          ))}
        </ul>
      ) : null}

      {result ? (
        <div className="mt-4 space-y-2 rounded-xl bg-emerald-50 px-3 py-3 text-sm text-emerald-950">
          <p className="font-semibold">
            {result.level === "got_it"
              ? "Shabash — you got it!"
              : result.level === "partly"
                ? "Almost there — nice try."
                : "Let's keep practising this idea."}
          </p>
          <div className="[&_p]:my-1">
            <TeacherMarkdown content={result.feedback} />
          </div>
          {result.followUpQuestion ? (
            <div className="text-emerald-900/90 [&_p]:my-1">
              <TeacherMarkdown content={result.followUpQuestion} />
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-3 flex gap-2">
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="I would explain it like this…"
              className="flex-1"
            />
            <MicDictateButton
              listening={mic.listening}
              supported={mic.supported}
              onToggle={mic.toggle}
            />
          </div>
          {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
          <Button
            type="button"
            className="mt-3"
            disabled={loading || !text.trim()}
            onClick={() => void submit()}
          >
            {loading ? "Checking…" : "Submit teach-back"}
          </Button>
        </>
      )}
    </div>
  );
}
