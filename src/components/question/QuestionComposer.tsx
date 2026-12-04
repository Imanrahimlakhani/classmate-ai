"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, FileUp, RefreshCw, ScanLine, Send } from "lucide-react";
import { VIDEO_ENABLED, config } from "@/lib/config";
import {
  ApiError,
  createLessonStreaming,
  requestVideoGeneration,
  scanWorksheet,
  type DeliveryMode,
} from "@/lib/api/client";
import { v4 as uuidv4 } from "uuid";
import { cn } from "@/lib/utils";
import {
  AgentProcessPanel,
  createInitialAgentSteps,
  reduceAgentSteps,
} from "@/components/lesson/AgentProcessPanel";
import type { AgentStepState } from "@/lib/agent/progress";
import { TeacherMarkdown } from "@/components/lesson/TeacherMarkdown";
import { TeacherPrepStage } from "@/components/teacher/TeacherPrepStage";
import { InputAssessBanner } from "@/components/lesson/InputAssessBanner";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { CameraCapture, type CapturedImage } from "@/components/question/CameraCapture";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { inferTeachingMode } from "@/lib/agents/classify";
import type { TeachingMode } from "@/lib/learner/types";

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

type Lang = "en" | "ur";

type LessonPreview = {
  lessonId: string;
  subject: string;
  topic: string;
  extractedQuestion: string;
  sections: Array<{ heading: string; body: string }>;
  finalAnswer: string;
};

export type LessonCreatedPayload = {
  lessonId: string;
  visual?: boolean;
  generationId?: string;
};

export interface QuestionComposerProps {
  className?: string;
  onLessonCreated?: (payload: LessonCreatedPayload) => void;
  /** Keep the user on this page and stream into an inline lesson view. */
  inlineLesson?: boolean;
  hero?: boolean;
}

function dataUrlToBase64(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

export function QuestionComposer({
  className,
  onLessonCreated,
  inlineLesson = false,
  hero = false,
}: QuestionComposerProps) {
  const router = useRouter();
  const { preferredLanguage, setPreferredLanguageLocal, credits } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const [question, setQuestion] = useState(() => {
    if (typeof window === "undefined") return "";
    const warmup = new URLSearchParams(window.location.search).get("warmup");
    if (warmup) {
      return `Quick warm-up: help me practise ${warmup} with one short question.`;
    }
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) return q;
    try {
      const seed = sessionStorage.getItem("classmate_ask_seed");
      if (seed) {
        sessionStorage.removeItem("classmate_ask_seed");
        return seed;
      }
    } catch {
      /* ignore */
    }
    return "";
  });
  const [mode, setMode] = useState<DeliveryMode>("written");
  const [language, setLanguage] = useState<Lang>(preferredLanguage);
  const [teachMode, setTeachMode] = useState<TeachingMode>(() => {
    if (typeof window === "undefined") return "explain";
    const saved = window.localStorage.getItem("classmate_teach_mode");
    if (saved === "answer" || saved === "explain") return saved;
    if (saved === "guide") return "answer";
    return "explain";
  });
  const [teachModeTouched, setTeachModeTouched] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string | null>(null);
  const [inputType, setInputType] = useState<"TEXT" | "CAMERA" | "UPLOAD">(
    "TEXT",
  );
  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agentSteps, setAgentSteps] = useState<AgentStepState[] | null>(null);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<LessonPreview | null>(null);
  const [assessBanner, setAssessBanner] = useState<{
    issues: string[];
    extractedText: string;
  } | null>(null);
  const [forceAssessProceed, setForceAssessProceed] = useState(false);

  useEffect(() => {
    setLanguage(preferredLanguage);
  }, [preferredLanguage]);

  useEffect(() => {
    if (!VIDEO_ENABLED && mode === "video") {
      setMode("written");
    }
  }, [mode]);

  useEffect(() => {
    if (teachModeTouched) return;
    const inferred = inferTeachingMode(
      question,
      imagePreview ? inputType : "TEXT",
    );
    setTeachMode(inferred);
  }, [question, imagePreview, inputType, teachModeTouched]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("classmate_teach_mode", teachMode);
  }, [teachMode]);

  const mic = useSpeechDictation({
    lang: language,
    value: question,
    onChange: setQuestion,
  });

  function clearImage() {
    setImagePreview(null);
    setImageMime(null);
    setInputType("TEXT");
    if (fileRef.current) fileRef.current.value = "";
  }

  function handleCamera(image: CapturedImage) {
    setImagePreview(image.dataUrl);
    setImageMime(image.mimeType);
    setInputType("CAMERA");
  }

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError("Please upload a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image is too large. Maximum size is 8 MB.");
      return;
    }
    setError(null);
    const dataUrl = await fileToDataUrl(file);
    setImagePreview(dataUrl);
    setImageMime(file.type);
    setInputType("UPLOAD");
  }

  function toggleLanguage() {
    const next: Lang = language === "en" ? "ur" : "en";
    setLanguage(next);
    setPreferredLanguageLocal(next);
  }

  async function handleSubmit(opts?: { forceAssessProceed?: boolean }) {
    mic.stop();
    const trimmed = question.trim();
    if (!trimmed && !imagePreview) {
      setError("Add a question or attach an image first.");
      return;
    }
    const wantVisual = VIDEO_ENABLED && mode === "video";
    if (wantVisual && credits < config.credits.videoCost) {
      setError(
        `Visual mode needs ${config.credits.videoCost} credits. You have ${credits}.`,
      );
      return;
    }
    setError(null);
    setAssessBanner(null);
    setPreview(null);
    setSubmitting(true);
    setAgentSteps(createInitialAgentSteps());
    // Visual needs a full explain-mode lesson for scenes — don't take the Guide path.
    const lessonTeachMode = wantVisual ? "explain" : teachMode;
    setAgentStatus(
      wantVisual
        ? "Building your visual lesson…"
        : lessonTeachMode === "answer"
          ? "Finding the answer…"
          : "ClassMate AI agent is working…",
    );
    const proceed =
      opts?.forceAssessProceed || forceAssessProceed || false;
    let earlyVisualStarted = false;
    try {
      const { lessonId } = await createLessonStreaming(
        {
          question: trimmed || "See attached image",
          explanationMode: wantVisual ? "video" : "written",
          language,
          inputType: imagePreview ? inputType : "TEXT",
          imageBase64: imagePreview ? dataUrlToBase64(imagePreview) : undefined,
          mimeType: imageMime ?? undefined,
          mode: lessonTeachMode,
          forceAssessProceed: proceed || undefined,
        },
        (event) => {
          if (event.type === "status") {
            if (!wantVisual) setAgentStatus(event.message);
            return;
          }
          if (event.type === "input_assess") {
            setAssessBanner({
              issues: event.assessment.issues || [],
              extractedText: event.assessment.extractedText || "",
            });
            setAgentStatus("Photo needs a closer look.");
            return;
          }
          if (event.type === "step") {
            setAgentSteps((prev) =>
              reduceAgentSteps(prev ?? createInitialAgentSteps(), event),
            );
            return;
          }
          if (event.type === "lesson") {
            if (wantVisual) {
              setPreview({
                lessonId: event.lessonId,
                subject: event.preview.subject,
                topic: event.preview.topic,
                extractedQuestion: event.preview.extractedQuestion,
                sections: [],
                finalAnswer: "",
              });
              setAgentStatus("Charging credits & starting visual lesson…");
              return;
            }
            setPreview({
              lessonId: event.lessonId,
              ...event.preview,
            });
            setAgentStatus(
              inlineLesson
                ? "Lesson ready"
                : lessonTeachMode === "answer"
                  ? "Answer ready…"
                  : "Explanation ready — opening full lesson…",
            );
            requestAnimationFrame(() => {
              previewRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            });
            return;
          }
          if (event.type === "complete") {
            setAgentStatus(
              wantVisual
                ? "Opening your visual lesson…"
                : "Lesson ready — opening…",
            );
          }
        },
      );
      setForceAssessProceed(false);

      if (wantVisual) {
        setAgentStatus("Charging credits & building visual lesson…");
        earlyVisualStarted = true;
        const visual = await requestVideoGeneration({
          lessonId,
          clientRequestId: uuidv4(),
        });
        const payload: LessonCreatedPayload = {
          lessonId,
          visual: true,
          generationId: visual.generationId,
        };
        if (inlineLesson) {
          onLessonCreated?.(payload);
          setAgentStatus(null);
          return;
        }
        router.push(
          `/lesson/${lessonId}?visual=1${
            visual.generationId ? `&gid=${visual.generationId}` : ""
          }`,
        );
        return;
      }

      if (inlineLesson) {
        onLessonCreated?.({ lessonId });
        setAgentStatus(null);
        return;
      }

      await new Promise((r) => setTimeout(r, 700));
      router.push(`/lesson/${lessonId}`);
    } catch (err) {
      if (err instanceof ApiError && err.message === "INPUT_ASSESS_BLOCKED") {
        setAgentStatus(null);
        return;
      }
      const message =
        err instanceof Error ? err.message : "Could not start lesson.";
      setError(
        /without a result|connection|network|failed to fetch|too long/i.test(
          message,
        )
          ? `${message} Tap Send to retry.`
          : wantVisual
            ? `${message} Visual lesson failed — tap Retry, or switch to Explain.`
            : message,
      );
      setAgentStatus(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScanWorksheet() {
    if (!imagePreview || !imageMime) {
      setError("Attach a worksheet photo first, then scan it.");
      return;
    }
    setError(null);
    setScanning(true);
    try {
      const worksheet = await scanWorksheet({
        imageBase64: dataUrlToBase64(imagePreview),
        mimeType: imageMime,
        caption: question.trim() || undefined,
      });
      router.push(`/worksheet/${worksheet.worksheetId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not scan that worksheet.",
      );
    } finally {
      setScanning(false);
    }
  }

  const textareaValue =
    mic.listening && mic.interim && mic.livePreview
      ? mic.livePreview
      : question;

  async function attachFile(file: File) {
    if (!ALLOWED_IMAGE_MIME.has(file.type)) {
      setError("Please upload a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image is too large. Maximum size is 8 MB.");
      return;
    }
    setError(null);
    const dataUrl = await fileToDataUrl(file);
    setImagePreview(dataUrl);
    setImageMime(file.type);
    setInputType("UPLOAD");
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const item = [...(e.clipboardData?.items || [])].find((i) =>
        i.type.startsWith("image/"),
      );
      if (!item) return;
      const file = item.getAsFile();
      if (file) void attachFile(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn("space-y-4", className)}>
      <div
        ref={dropRef}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files?.[0];
          if (file) void attachFile(file);
        }}
        className={cn(
          hero &&
            "rounded-[var(--radius-card)] border border-border bg-surface p-4 sm:p-5 shadow-[var(--shadow-card)]",
        )}
      >
        <div className="relative">
          <Textarea
            value={textareaValue}
            onChange={(e) => {
              if (mic.listening) mic.stop();
              setQuestion(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (!submitting && !scanning) void handleSubmit();
              }
            }}
            placeholder="Ask anything or snap your homework…"
            className={cn(
              "text-base pr-12 border-0 shadow-none focus-visible:ring-0 bg-transparent",
              hero ? "min-h-[120px] sm:min-h-[140px]" : "min-h-[120px]",
            )}
            aria-label="Your question"
            dir={language === "ur" ? "rtl" : "ltr"}
          />
          <div className="absolute right-2 top-2">
            <MicDictateButton
              listening={mic.listening}
              supported={mic.supported}
              disabled={submitting || scanning}
              onToggle={mic.toggle}
            />
          </div>
        </div>

        {imagePreview ? (
          <div className="mt-3 relative rounded-[var(--radius-control)] border border-border bg-background p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imagePreview}
              alt="Attached question"
              className="max-h-40 w-full rounded-xl object-contain"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={clearImage}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                Remove
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleScanWorksheet()}
                loading={scanning}
                disabled={submitting}
              >
                <ScanLine className="h-4 w-4" aria-hidden />
                Full worksheet
              </Button>
            </div>
          </div>
        ) : null}

        <div
          className="mt-3 flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-border bg-background p-1"
          role="group"
          aria-label="Mode"
        >
          {(
            [
              ["answer", "✓ Tell answer"],
              ["explain", "📖 Explain"],
              ...(VIDEO_ENABLED
                ? ([["video", `🎬 Visual (${config.credits.videoCost} cr)`]] as const)
                : []),
            ] as const
          ).map(([id, label]) => {
            const active =
              id === "video" ? mode === "video" : teachMode === id && mode !== "video";
            return (
              <button
                key={id}
                type="button"
                className={cn(
                  "rounded-[10px] px-3 py-2 text-xs sm:text-sm font-medium flex-1 min-w-[30%]",
                  active && "bg-surface shadow-sm text-foreground",
                  !active && "text-foreground-muted hover:text-foreground",
                )}
                onClick={() => {
                  if (id === "video") {
                    setMode("video");
                    setTeachMode("explain");
                    return;
                  }
                  setMode("written");
                  setTeachModeTouched(true);
                  setTeachMode(id as TeachingMode);
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {assessBanner ? (
          <div className="mt-3">
            <InputAssessBanner
              issues={assessBanner.issues}
              extractedText={assessBanner.extractedText}
              onRetake={() => {
                setAssessBanner(null);
                setCameraOpen(true);
              }}
              onProceed={() => {
                setForceAssessProceed(true);
                setAssessBanner(null);
                void handleSubmit({ forceAssessProceed: true });
              }}
            />
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileRef.current?.click()}
            aria-label="Upload or scan homework"
          >
            <FileUp className="h-4 w-4" aria-hidden />
            Upload
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setCameraOpen(true)}
            aria-label="Open camera"
          >
            <Camera className="h-4 w-4" aria-hidden />
            Camera
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void attachFile(file);
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleLanguage}
            className="ml-auto"
          >
            {language === "en" ? "EN · English" : "UR · اردو"}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            loading={submitting}
            disabled={scanning}
            aria-label="Send question"
          >
            <Send className="h-4 w-4" aria-hidden />
            Ask
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-foreground-muted">
          Enter to send · Shift+Enter for a new line · paste or drop screenshots
        </p>
      </div>

      {error ? (
        <div
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-danger-soft dark:border-transparent dark:text-danger"
          role="alert"
        >
          <p>{error}</p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => void handleSubmit()}
            disabled={submitting}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {scanning ? (
        <TeacherPrepStage
          variant="scan"
          phase="scanning"
          progressPct={55}
          progressLabel="Scanning your page…"
          language={language === "ur" ? "ur" : "en"}
          subject="Worksheet"
          scanImageUrl={imagePreview}
        />
      ) : null}

      {agentSteps && !scanning ? (
        <div ref={previewRef} className="space-y-3">
          <TeacherPrepStage
            variant="compact"
            phase={
              mode === "video"
                ? "understanding"
                : teachMode === "explain"
                  ? "explaining"
                  : "understanding"
            }
            progressPct={
              agentSteps.every(
                (s) => s.status === "completed" || s.status === "skipped",
              )
                ? 100
                : Math.max(
                    12,
                    Math.round(
                      (agentSteps.filter((s) => s.status === "completed").length /
                        Math.max(agentSteps.length, 1)) *
                        90,
                    ),
                  )
            }
            progressLabel={agentStatus || "Miss Ayesha is preparing…"}
            language={language === "ur" ? "ur" : "en"}
            subject="General"
            questionPreview={question.slice(0, 80)}
            error={error}
          />
          <AgentProcessPanel
            steps={agentSteps}
            statusMessage={agentStatus}
            error={error}
            open={false}
          />
        </div>
      ) : null}

      {!inlineLesson && preview ? (
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
          <div className="flex justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold">
                {preview.topic || preview.subject}
              </h3>
              <p className="text-sm text-foreground-muted">
                {preview.extractedQuestion}
              </p>
            </div>
            <Link
              href={`/lesson/${preview.lessonId}`}
              className="text-sm font-medium text-primary"
            >
              Open lesson
            </Link>
          </div>
          {preview.sections.slice(0, 2).map((section) => (
            <div key={section.heading}>
              <h4 className="font-semibold mb-1">{section.heading}</h4>
              <TeacherMarkdown content={section.body} />
            </div>
          ))}
        </div>
      ) : null}

      <CameraCapture
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCamera}
      />
    </div>
  );
}
