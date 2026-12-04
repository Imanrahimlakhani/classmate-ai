"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { v4 as uuidv4 } from "uuid";
import { Copy, Sparkles } from "lucide-react";
import { ListenButton } from "@/components/lesson/ListenButton";
import { VIDEO_ENABLED, config } from "@/lib/config";
import {
  requestReexplain,
  requestVideoGeneration,
  submitFollowUp,
  type DeliveryMode,
  type LessonDetailResponse,
} from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { formatFormulaForDisplay } from "@/lib/lesson/formatFormula";
import {
  normalizeLessonContent,
  type LessonContent,
} from "@/lib/schemas/lesson";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { VerificationPanel } from "@/components/lesson/VerificationPanel";
import { CreditConfirmModal } from "@/components/lesson/CreditConfirmModal";
import { VisualLessonHost } from "@/components/visual/VisualLessonHost";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";
import { AdaptiveCheck } from "@/components/lesson/AdaptiveCheck";
import { LessonVisualAid } from "@/components/lesson/LessonVisualAid";
import { GuideStepper } from "@/components/lesson/GuideStepper";
import { TeachBackCard } from "@/components/lesson/TeachBackCard";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { deriveLessonTitle } from "@/lib/lessons/meta";


export interface LessonViewProps {
  lessonId: string;
  initial: LessonDetailResponse;
  /** User already chose Visual on the composer — don't ask again. */
  autoStartVisual?: boolean;
  seedGenerationId?: string;
}

export function LessonView({
  lessonId,
  initial,
  autoStartVisual = false,
  seedGenerationId,
}: LessonViewProps) {
  const router = useRouter();
  const { credits, refreshProfile, preferredLanguage, profile } = useAuth();
  const [content] = useState<LessonContent>(() =>
    normalizeLessonContent(initial.content),
  );
  const isUrdu = content.language === "ur" || preferredLanguage === "ur";
  const [generationId, setGenerationId] = useState<string | undefined>(
    seedGenerationId ||
      initial.videoGeneration?.generationId ||
      undefined,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [videoLoading, setVideoLoading] = useState(false);
  const autoStartedRef = useRef(false);
  const visualRef = useRef<HTMLDivElement>(null);
  const [followUp, setFollowUp] = useState("");
  const [followMode, setFollowMode] = useState<DeliveryMode>("written");
  const [followLoading, setFollowLoading] = useState(false);
  const followMic = useSpeechDictation({
    lang: preferredLanguage,
    value: followUp,
    onChange: setFollowUp,
  });
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reexplainLoading, setReexplainLoading] = useState(false);
  const [showWrittenNotes, setShowWrittenNotes] = useState(false);
  const [altExplanation, setAltExplanation] = useState<{
    opener: string;
    content: string;
    style: string;
  } | null>(null);
  const isGuide =
    content.mode === "guide" &&
    Array.isArray(content.guideSteps) &&
    content.guideSteps.length > 0;
  const isAnswerOnly = content.mode === "answer";

  const sections = content.sections?.length
    ? content.sections
    : content.solutionSteps.map((s) => ({
        heading: s.title,
        body: [s.action, s.explanation, s.formula ? `$$${s.formula}$$` : ""]
          .filter(Boolean)
          .join("\n\n"),
      }));

  const plainExplanation = useMemo(() => {
    const lines = [
      content.explanationIntroduction,
      ...sections.map((s) => `## ${s.heading}\n${s.body}`),
      `## Final answers\n${content.finalAnswer}`,
    ].filter(Boolean);
    return lines.join("\n\n");
  }, [content.explanationIntroduction, content.finalAnswer, sections]);

  const copyExplanation = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(plainExplanation);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  }, [plainExplanation]);

  const generateVideo = useCallback(
    async (opts?: { skipConfirmClose?: boolean }) => {
      setVideoLoading(true);
      setError(null);
      try {
        const clientRequestId = uuidv4();
        const res = await requestVideoGeneration({ lessonId, clientRequestId });
        if (res.generationId) {
          setGenerationId(res.generationId);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.set("visual", "1");
            url.searchParams.set("gid", res.generationId);
            window.history.replaceState({}, "", url.toString());
          }
        }
        await refreshProfile();
        requestAnimationFrame(() => {
          visualRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Visual lesson request failed.",
        );
      } finally {
        setVideoLoading(false);
        if (!opts?.skipConfirmClose) setConfirmOpen(false);
      }
    },
    [lessonId, refreshProfile],
  );

  useEffect(() => {
    if (!VIDEO_ENABLED || !autoStartVisual) return;
    if (generationId || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void generateVideo({ skipConfirmClose: true });
  }, [autoStartVisual, generationId, generateVideo]);

  useEffect(() => {
    if (!generationId) return;
    requestAnimationFrame(() => {
      visualRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [generationId]);

  async function handleFollowUp() {
    followMic.stop();
    const q = followUp.trim();
    if (!q) {
      setError("Type a follow-up question before sending.");
      return;
    }
    if (
      VIDEO_ENABLED &&
      followMode === "video" &&
      credits < config.credits.videoCost
    ) {
      setError(
        `You need ${config.credits.videoCost} credits for a video follow-up.`,
      );
      return;
    }
    setFollowLoading(true);
    setError(null);
    try {
      const wantVisual = VIDEO_ENABLED && followMode === "video";
      const res = await submitFollowUp(
        lessonId,
        q,
        preferredLanguage,
        wantVisual ? "video" : "written",
      );
      setFollowUp("");
      await refreshProfile();

      if (wantVisual) {
        // Same path as composer: start visual after the written follow-up exists.
        const visual = await requestVideoGeneration({
          lessonId: res.lessonId,
          clientRequestId: uuidv4(),
        });
        await refreshProfile();
        router.push(
          `/lesson/${res.lessonId}?visual=1${
            visual.generationId ? `&gid=${visual.generationId}` : ""
          }`,
        );
        return;
      }

      router.push(`/lesson/${res.lessonId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Follow-up failed.");
    } finally {
      setFollowLoading(false);
    }
  }

  const showExample =
    Boolean(content.additionalExample?.trim()) &&
    content.teachingLevel !== "primary" &&
    content.difficulty !== "beginner";

  const preferVisual = Boolean(generationId || autoStartVisual);
  const showVisualCta = !generationId && !autoStartVisual && !videoLoading;

  async function handleReexplain() {
    setReexplainLoading(true);
    setError(null);
    try {
      const res = await requestReexplain(lessonId);
      // Don't re-prompt for visual if they already chose Visual for this lesson.
      if (res.suggestVisual && VIDEO_ENABLED && !preferVisual) {
        setConfirmOpen(true);
      } else if (res.suggestVisual && preferVisual && !generationId) {
        void generateVideo({ skipConfirmClose: true });
      }
      setAltExplanation({
        opener: res.opener,
        content: res.content,
        style: res.style,
      });
      setShowWrittenNotes(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not re-explain.");
    } finally {
      setReexplainLoading(false);
    }
  }

  const visualSection = VIDEO_ENABLED ? (
    <div ref={visualRef}>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>
            {preferVisual ? "Your visual lesson" : "Visual lesson"}
          </CardTitle>
          {showVisualCta ? (
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={credits < config.credits.videoCost}
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              Generate video ({config.credits.videoCost} credits)
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="px-3 sm:px-4 pb-3 sm:pb-4">
          {generationId ? (
            <VisualLessonHost
              generationId={generationId}
              lessonId={lessonId}
              language={content.language === "ur" ? "ur" : "en"}
              subject={content.subject || content.topic || "General"}
              questionPreview={
                content.extractedQuestion || content.originalQuestion || ""
              }
              sneakPeek={
                content.finalAnswer
                  ? content.finalAnswer.replace(/\s+/g, " ").slice(0, 80)
                  : null
              }
              onOpenNotes={() => setShowWrittenNotes(true)}
            />
          ) : videoLoading || autoStartVisual ? (
            <VisualLessonHost
              generationId=""
              lessonId={lessonId}
              language={content.language === "ur" ? "ur" : "en"}
              subject={content.subject || content.topic || "General"}
              questionPreview={
                content.extractedQuestion || content.originalQuestion || ""
              }
              sneakPeek={
                content.finalAnswer
                  ? content.finalAnswer.replace(/\s+/g, " ").slice(0, 80)
                  : null
              }
              onOpenNotes={() => setShowWrittenNotes(true)}
            />
          ) : (
            <p className="text-sm text-foreground-muted">
              Get an animated, narrated visual walkthrough — equations step by
              step, diagrams, and a quick quiz. Works on mobile; no video
              download.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  ) : null;

  return (
    <div
      className="grid gap-8 lg:grid-cols-[minmax(0,720px)_minmax(240px,1fr)] lg:items-start"
      dir={isUrdu ? "rtl" : "ltr"}
    >
      <div className="space-y-8 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-foreground-muted">
            {content.subject} · {content.topic}
            {isGuide ? " · Guide" : " · Explain"}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-1 text-balance">
            {deriveLessonTitle({
              title: content.topic,
              topic: content.topic,
              subject: content.subject,
              extractedQuestion: content.extractedQuestion,
              originalQuestion: content.originalQuestion,
            })}
          </h1>
          {content.extractedQuestion &&
          content.extractedQuestion.length > 60 ? (
            <p className="mt-2 text-sm text-foreground-muted line-clamp-3">
              {content.extractedQuestion}
            </p>
          ) : null}
        </div>
        <div className="lg:hidden">
          <VerificationPanel
            status={content.verificationStatus}
            report={content.verificationReport}
          />
        </div>
      </div>

      {preferVisual ? visualSection : null}

      {preferVisual ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowWrittenNotes((v) => !v)}
          >
            {showWrittenNotes ? "Hide written notes" : "Show written notes"}
          </Button>
        </div>
      ) : null}

      {isGuide && (!preferVisual || showWrittenNotes) ? (
        <GuideStepper
          lessonId={lessonId}
          intro={content.explanationIntroduction || "Let's solve this together."}
          steps={content.guideSteps || []}
          keyIdeas={content.keyIdeas || content.conceptsRequired || []}
          initialState={content.guideState}
          language={isUrdu ? "ur" : "en"}
          finalAnswer={content.finalAnswer}
        />
      ) : null}

      {isAnswerOnly && (!preferVisual || showWrittenNotes) ? (
        <article className="rounded-3xl border border-border bg-surface px-5 py-6 sm:px-8 sm:py-8 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-xl font-semibold">Answer</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={copyExplanation}
            >
              <Copy className="h-4 w-4" aria-hidden />
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p className="text-xs uppercase tracking-wide text-foreground-muted mb-3">
            Tell Answer · no explanation
          </p>
          <div className="rounded-2xl border border-primary/20 bg-primary-soft/40 px-4 py-4">
            <TeacherMarkdown content={content.finalAnswer} />
          </div>
          <p className="mt-4 text-sm text-foreground-muted">
            Want the full lesson? Ask again with Explain or Visual.
          </p>
        </article>
      ) : null}

      {!isGuide && !isAnswerOnly && (!preferVisual || showWrittenNotes) ? (
        <>
          <article className="rounded-3xl border border-border bg-surface px-5 py-6 sm:px-8 sm:py-8 shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <h2 className="font-display text-xl font-semibold">Explanation</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={reexplainLoading}
                  onClick={() => void handleReexplain()}
                >
                  Explain differently
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={copyExplanation}
                >
                  <Copy className="h-4 w-4" aria-hidden />
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            {altExplanation ? (
              <div className="mb-6 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3">
                <p className="text-sm font-medium text-sky-900">
                  {altExplanation.opener}
                </p>
                <div className="mt-2">
                  <TeacherMarkdown content={altExplanation.content} />
                </div>
              </div>
            ) : null}

            {content.explanationIntroduction?.trim() ? (
              <TeacherMarkdown content={content.explanationIntroduction} />
            ) : null}

            {content.visualAids
              ?.filter((v) => !v.afterHeading?.trim())
              .map((aid, i) => (
                <LessonVisualAid
                  key={`visual-top-${aid.title}-${i}`}
                  aid={aid}
                />
              ))}

            <div className="space-y-8">
              {sections.map((section, index) => (
                <section
                  key={`${section.heading}-${index}`}
                  className="space-y-2"
                >
                  <h3 className="font-display text-lg sm:text-xl font-semibold text-foreground">
                    {section.heading}
                  </h3>
                  <TeacherMarkdown content={section.body} />
                  {content.visualAids
                    ?.filter(
                      (v) =>
                        v.afterHeading?.trim() &&
                        v.afterHeading.trim().toLowerCase() ===
                          section.heading.trim().toLowerCase(),
                    )
                    .map((aid, i) => (
                      <LessonVisualAid
                        key={`visual-${section.heading}-${i}`}
                        aid={aid}
                      />
                    ))}
                </section>
              ))}
            </div>

            {content.visualAids
              ?.filter((v) => {
                const after = v.afterHeading?.trim();
                if (!after) return false;
                return !sections.some(
                  (s) =>
                    s.heading.trim().toLowerCase() === after.toLowerCase(),
                );
              })
              .map((aid, i) => (
                <LessonVisualAid
                  key={`visual-extra-${aid.title}-${i}`}
                  aid={aid}
                />
              ))}

            <div className="mt-8 rounded-2xl bg-primary-soft border border-blue-100 px-5 py-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-primary">
                  Final answers
                </p>
                <ListenButton
                  text={[
                    content.explanationIntroduction,
                    ...(content.sections || []).map(
                      (s) => `${s.heading}. ${s.body}`,
                    ),
                    content.finalAnswer,
                  ]
                    .filter(Boolean)
                    .join("\n\n")}
                  lang={isUrdu ? "ur" : "en"}
                  label="Hear this lesson"
                />
              </div>
              <TeacherMarkdown content={content.finalAnswer} />
            </div>

            {content.relevantFormulas?.length ? (
              <div className="mt-6">
                <p className="text-sm font-medium mb-2">Useful formulas</p>
                <ul className="space-y-2">
                  {content.relevantFormulas.map((formula) => (
                    <li key={formula}>
                      <TeacherMarkdown
                        content={formatFormulaForDisplay(formula)}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {showExample ? (
              <div className="mt-6 border-t border-border pt-6">
                <h3 className="font-display text-lg font-semibold mb-2">
                  Another quick example
                </h3>
                <TeacherMarkdown content={content.additionalExample || ""} />
              </div>
            ) : null}
          </article>

          {content.keyIdeas?.length ? (
            <TeachBackCard
              lessonId={lessonId}
              keyIdeas={content.keyIdeas}
              language={isUrdu ? "ur" : "en"}
            />
          ) : null}

          {content.checkQuestion?.prompt ||
          content.practiceQuestion?.trim() ? (
            <AdaptiveCheck
              lessonId={lessonId}
              initialCheck={
                content.checkQuestion ??
                (content.practiceQuestion
                  ? {
                      prompt: content.practiceQuestion,
                      expectedAnswer: content.finalAnswer.slice(0, 200),
                      conceptFocus:
                        content.conceptsRequired?.[0] ||
                        content.topic ||
                        "core idea",
                      hint: "",
                    }
                  : null)
              }
            />
          ) : null}
        </>
      ) : null}

      {!preferVisual ? visualSection : null}

      <Card>
        <CardHeader>
          <CardTitle>Ask a follow-up</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Textarea
              value={
                followMic.listening && followMic.interim && followMic.livePreview
                  ? followMic.livePreview
                  : followUp
              }
              onChange={(e) => {
                if (followMic.listening) followMic.stop();
                setFollowUp(e.target.value);
              }}
              placeholder="Still unclear about a step? Type or use the mic."
              className="pr-12"
              aria-label="Follow-up question"
            />
            <div className="absolute right-3 top-3">
              <MicDictateButton
                listening={followMic.listening}
                supported={followMic.supported}
                disabled={followLoading}
                onToggle={followMic.toggle}
              />
            </div>
            {followMic.listening ? (
              <p className="mt-2 text-xs text-red-600">Listening… tap mic to stop.</p>
            ) : null}
            {followMic.error ? (
              <p className="mt-2 text-xs text-amber-700">{followMic.error}</p>
            ) : null}
          </div>
          {/* Don't re-ask for Visual when they already opened this lesson as Visual. */}
          {VIDEO_ENABLED && !preferVisual ? (
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Follow-up answer format"
            >
              <button
                type="button"
                onClick={() => setFollowMode("written")}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors",
                  followMode === "written"
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-background hover:border-primary/40",
                )}
              >
                Written (Free)
              </button>
              <button
                type="button"
                onClick={() => setFollowMode("video")}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors",
                  followMode === "video"
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-background hover:border-primary/40",
                )}
              >
                Visual ({config.credits.videoCost} credits)
              </button>
            </div>
          ) : preferVisual ? (
            <p className="text-xs text-foreground-muted">
              Follow-ups stay written so we don&apos;t charge again for another
              visual.
            </p>
          ) : null}
          <Button
            type="button"
            onClick={() => {
              if (preferVisual) setFollowMode("written");
              void handleFollowUp();
            }}
            loading={followLoading}
            disabled={
              VIDEO_ENABLED &&
              !preferVisual &&
              followMode === "video" &&
              credits < config.credits.videoCost
            }
          >
            {!preferVisual && VIDEO_ENABLED && followMode === "video"
              ? "Send follow-up as visual lesson"
              : "Send written follow-up"}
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
        onConfirm={() => void generateVideo()}
        loading={videoLoading}
      />
      </div>

      <aside className="hidden lg:block space-y-4 sticky top-20">
        <VerificationPanel
          status={content.verificationStatus}
          report={content.verificationReport}
        />
        {content.keyIdeas && content.keyIdeas.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>Key ideas</CardTitle>
            </CardHeader>
            <CardContent className="overflow-hidden">
              <ul className="space-y-2 text-sm text-foreground-muted">
                {content.keyIdeas.slice(0, 5).map((idea) => (
                  <li
                    key={idea}
                    className="flex gap-1 overflow-hidden [&_.katex]:max-w-full [&_.katex-display]:overflow-x-auto [&_p]:my-0"
                  >
                    <span aria-hidden>•</span>
                    <div className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                      <TeacherMarkdown content={idea} />
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          loading={reexplainLoading}
          onClick={() => void handleReexplain()}
        >
          Explain differently 🔄
        </Button>
      </aside>
    </div>
  );
}
