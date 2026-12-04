"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, FileUp, RefreshCw, ScanLine, Send } from "lucide-react";
import { VIDEO_ENABLED, config } from "@/lib/config";
import {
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
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { Badge } from "@/components/ui/Badge";
import { CameraCapture, type CapturedImage } from "@/components/question/CameraCapture";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";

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

export interface QuestionComposerProps {
  className?: string;
  onLessonCreated?: (lessonId: string) => void;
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
}: QuestionComposerProps) {
  const router = useRouter();
  const { preferredLanguage, setPreferredLanguageLocal, credits } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const [question, setQuestion] = useState("");
  const [mode, setMode] = useState<DeliveryMode>("written");
  const [language, setLanguage] = useState<Lang>(preferredLanguage);

  useEffect(() => {
    setLanguage(preferredLanguage);
  }, [preferredLanguage]);

  useEffect(() => {
    if (!VIDEO_ENABLED && mode === "video") {
      setMode("written");
    }
  }, [mode]);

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

  async function handleSubmit() {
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
    setPreview(null);
    setSubmitting(true);
    setAgentSteps(createInitialAgentSteps());
    setAgentStatus("ClassMate AI agent is working…");
    try {
      const { lessonId } = await createLessonStreaming(
        {
          question: trimmed || "See attached image",
          explanationMode: wantVisual ? "video" : "written",
          language,
          inputType: imagePreview ? inputType : "TEXT",
          imageBase64: imagePreview ? dataUrlToBase64(imagePreview) : undefined,
          mimeType: imageMime ?? undefined,
        },
        (event) => {
          if (event.type === "status") {
            setAgentStatus(event.message);
            return;
          }
          if (event.type === "step") {
            setAgentSteps((prev) =>
              reduceAgentSteps(prev ?? createInitialAgentSteps(), event),
            );
            return;
          }
          if (event.type === "lesson") {
            setPreview({
              lessonId: event.lessonId,
              ...event.preview,
            });
            setAgentStatus(
              wantVisual
                ? "Written base ready — starting visual lesson…"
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
                ? "Starting narrated visual lesson…"
                : "Lesson ready — opening…",
            );
          }
        },
      );
      onLessonCreated?.(lessonId);

      if (wantVisual) {
        setAgentStatus("Charging credits & building visual lesson…");
        const visual = await requestVideoGeneration({
          lessonId,
          clientRequestId: uuidv4(),
        });
        router.push(
          `/lesson/${lessonId}?visual=1${
            visual.generationId ? `&gid=${visual.generationId}` : ""
          }`,
        );
        return;
      }

      await new Promise((r) => setTimeout(r, 700));
      router.push(`/lesson/${lessonId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start lesson.");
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

  return (
    <div className={cn("space-y-4", className)}>
      <div className="relative">
        <Textarea
          value={textareaValue}
          onChange={(e) => {
            if (mic.listening) mic.stop();
            setQuestion(e.target.value);
          }}
          placeholder="What are you struggling to understand today? Type or tap the mic."
          className="min-h-[140px] text-base pr-12"
          aria-label="Your question"
          dir={language === "ur" ? "rtl" : "ltr"}
        />
        <div className="absolute right-3 top-3">
          <MicDictateButton
            listening={mic.listening}
            supported={mic.supported}
            disabled={submitting || scanning}
            onToggle={mic.toggle}
          />
        </div>
        {mic.listening ? (
          <p className="mt-2 text-xs text-red-600 flex items-center gap-2">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
            Listening… speak your full question. Tap the mic to stop.
          </p>
        ) : null}
        {mic.error ? (
          <p className="mt-2 text-xs text-amber-700" role="status">
            {mic.error}
          </p>
        ) : null}
      </div>

      {imagePreview ? (
        <div className="relative rounded-2xl border border-border bg-surface p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imagePreview}
            alt="Attached question"
            className="max-h-48 w-full rounded-xl object-contain"
          />
          <div className="mt-3 flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={clearImage}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              Remove
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCameraOpen(true)}
            >
              Retake
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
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
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => fileRef.current?.click()}
          aria-label="Upload image"
        >
          <FileUp className="h-4 w-4" aria-hidden />
          Upload
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleFile}
        />

        {VIDEO_ENABLED ? (
          <div
            className="ml-auto flex rounded-xl border border-border p-0.5 bg-background"
            role="group"
            aria-label="Explanation mode"
          >
            <button
              type="button"
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                mode === "written" && "bg-surface shadow-sm text-foreground",
              )}
              onClick={() => setMode("written")}
            >
              Written <span className="text-foreground-muted">(Free)</span>
            </button>
            <button
              type="button"
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                mode === "video" && "bg-surface shadow-sm text-foreground",
              )}
              onClick={() => setMode("video")}
            >
              Visual ({config.credits.videoCost} credits)
            </button>
          </div>
        ) : (
          <p className="ml-auto text-xs text-foreground-muted">
            Written explanations (free)
          </p>
        )}
      </div>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={toggleLanguage}
          aria-label={`Language ${language === "en" ? "English" : "Urdu"}`}
        >
          {language === "en" ? "EN" : "UR"}
          <Badge variant="neutral" className="ml-1">
            {language === "en" ? "English" : "اردو"}
          </Badge>
        </Button>

        <div className="flex flex-wrap gap-2">
          {imagePreview ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleScanWorksheet()}
              loading={scanning}
              disabled={submitting}
              aria-label="Scan whole worksheet"
            >
              <ScanLine className="h-4 w-4" aria-hidden />
              Scan worksheet
            </Button>
          ) : null}
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            loading={submitting}
            disabled={scanning}
            aria-label="Send question"
          >
            <Send className="h-4 w-4" aria-hidden />
            Send
          </Button>
        </div>
      </div>
      {imagePreview ? (
        <p className="text-xs text-foreground-muted">
          Whole page of questions? Use <strong>Scan worksheet</strong> to split
          them and track each one. Use <strong>Send</strong> for a single
          question photo.
        </p>
      ) : null}

      {agentSteps ? (
        <AgentProcessPanel
          steps={agentSteps}
          statusMessage={agentStatus}
          error={error}
          open
        />
      ) : null}

      {preview ? (
        <div
          ref={previewRef}
          className="rounded-2xl border border-border bg-surface p-5 space-y-4"
          dir={language === "ur" ? "rtl" : "ltr"}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
                Live explanation
              </p>
              <h3 className="font-display text-lg font-semibold mt-1">
                {preview.topic || preview.subject}
              </h3>
              <p className="text-sm text-foreground-muted mt-1">
                {preview.extractedQuestion}
              </p>
            </div>
            <Link
              href={`/lesson/${preview.lessonId}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Open full lesson
            </Link>
          </div>
          {preview.sections.map((section) => (
            <div key={section.heading}>
              <h4 className="font-display font-semibold mb-1">
                {section.heading}
              </h4>
              <TeacherMarkdown content={section.body} />
            </div>
          ))}
          {preview.finalAnswer ? (
            <div className="rounded-xl bg-primary-soft border border-blue-100 px-4 py-3">
              <p className="text-sm font-medium text-primary mb-1">
                Final answers
              </p>
              <TeacherMarkdown content={preview.finalAnswer} />
            </div>
          ) : null}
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
