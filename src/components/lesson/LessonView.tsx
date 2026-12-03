"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import { BlockMath, InlineMath } from "react-katex";
import { Copy, Video } from "lucide-react";
import { config } from "@/lib/config";
import { requestVideoGeneration, submitFollowUp, type LessonDetailResponse } from "@/lib/api/client";
import type { LessonContent } from "@/lib/schemas/lesson";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { VerificationBadge } from "@/components/lesson/VerificationBadge";
import { CreditConfirmModal } from "@/components/lesson/CreditConfirmModal";
import { VideoPlayer } from "@/components/lesson/VideoPlayer";

function MathText({ text, block }: { text: string; block?: boolean }) {
  if (block) {
    return <BlockMath math={text} />;
  }
  return <InlineMath math={text} />;
}

function StepFormula({ formula }: { formula?: string }) {
  if (!formula) return null;
  return (
    <div className="mt-2 text-sm">
      <MathText text={formula} block />
    </div>
  );
}

export interface LessonViewProps {
  lessonId: string;
  initial: LessonDetailResponse;
}

export function LessonView({ lessonId, initial }: LessonViewProps) {
  const router = useRouter();
  const { credits, refreshProfile, preferredLanguage } = useAuth();
  const [content, setContent] = useState<LessonContent>(initial.content);
  const [verificationStatus, setVerificationStatus] = useState(
    initial.content.verificationStatus,
  );
  const [generationId, setGenerationId] = useState<string | undefined>(
    initial.videoGeneration?.generationId,
  );
  const [videoUrl, setVideoUrl] = useState<string | undefined>(
    initial.videoGeneration?.videoUrl ?? initial.videoGeneration?.signedUrl,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const [followUp, setFollowUp] = useState("");
  const [followLoading, setFollowLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plainExplanation = useMemo(() => {
    const lines = [
      content.explanationIntroduction,
      ...content.solutionSteps.map(
        (s) =>
          `Step ${s.stepNumber}: ${s.title}\n${s.action}\n${s.explanation}`,
      ),
      `Final answer: ${content.finalAnswer}`,
      content.verificationDetails,
    ];
    return lines.join("\n\n");
  }, [content]);

  const copyExplanation = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(plainExplanation);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }, [plainExplanation]);

  async function generateVideo() {
    setVideoLoading(true);
    setError(null);
    try {
      const clientRequestId = uuidv4();
      const res = await requestVideoGeneration({ lessonId, clientRequestId });
      setGenerationId(res.generationId);
      setVideoUrl(undefined);
      await refreshProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video request failed.");
    } finally {
      setVideoLoading(false);
      setConfirmOpen(false);
    }
  }

  async function handleFollowUp() {
    const q = followUp.trim();
    if (!q) return;
    setFollowLoading(true);
    setError(null);
    try {
      const res = await submitFollowUp(lessonId, q, preferredLanguage);
      setFollowUp("");
      router.push(`/lesson/${res.lessonId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Follow-up failed.");
    } finally {
      setFollowLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-foreground-muted">
            {content.subject} · {content.topic} · {content.difficulty}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-1">
            {content.originalQuestion}
          </h1>
        </div>
        <VerificationBadge status={verificationStatus} />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <CardTitle>Explanation</CardTitle>
          <Button type="button" variant="ghost" size="sm" onClick={copyExplanation}>
            <Copy className="h-4 w-4" aria-hidden />
            {copied ? "Copied" : "Copy"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-6 prose prose-slate max-w-none">
          <p className="text-foreground-muted leading-relaxed">
            {content.explanationIntroduction}
          </p>

          <ol className="space-y-6 list-none p-0 m-0">
            {content.solutionSteps.map((step) => (
              <li
                key={step.stepNumber}
                className="rounded-2xl border border-border bg-background p-4"
              >
                <p className="text-xs font-medium text-primary uppercase tracking-wide">
                  Step {step.stepNumber}
                </p>
                <h3 className="font-display text-lg font-semibold mt-1">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-foreground-muted">{step.action}</p>
                <p className="mt-2 text-sm leading-relaxed">{step.explanation}</p>
                <StepFormula formula={step.formula} />
              </li>
            ))}
          </ol>

          <div className="rounded-2xl bg-primary-soft border border-blue-100 p-4">
            <p className="text-sm font-medium text-primary">Final answer</p>
            <p className="mt-1 font-display text-lg">{content.finalAnswer}</p>
          </div>

          {content.relevantFormulas.length > 0 ? (
            <div>
              <p className="text-sm font-medium mb-2">Key formulas</p>
              <ul className="space-y-2">
                {content.relevantFormulas.map((f) => (
                  <li key={f} className="text-sm">
                    <MathText text={f} block />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="text-sm text-foreground-muted border-t border-border pt-4">
            {content.verificationDetails}
          </p>
          <p className="text-xs text-foreground-muted">{content.confidenceNotes}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Video lesson</CardTitle>
          {!generationId && !videoUrl ? (
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={credits < config.credits.videoCost}
            >
              <Video className="h-4 w-4" aria-hidden />
              Generate video ({config.credits.videoCost} credits)
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {generationId || videoUrl ? (
            <VideoPlayer
              generationId={generationId ?? ""}
              initialUrl={videoUrl}
            />
          ) : (
            <p className="text-sm text-foreground-muted">
              Turn this lesson into a narrated whiteboard-style video when you
              are ready.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ask a follow-up</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            placeholder="Still unclear about a step? Ask here."
            aria-label="Follow-up question"
          />
          <Button
            type="button"
            onClick={handleFollowUp}
            loading={followLoading}
            disabled={!followUp.trim()}
          >
            Send follow-up
          </Button>
        </CardContent>
      </Card>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <CreditConfirmModal
        open={confirmOpen}
        credits={credits}
        onClose={() => setConfirmOpen(false)}
        onConfirm={generateVideo}
        loading={videoLoading}
      />
    </div>
  );
}