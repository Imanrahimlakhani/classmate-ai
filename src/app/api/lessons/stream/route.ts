import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/config";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";
import { inferTeachingMode } from "@/lib/agents/classify";
import { assessInput } from "@/lib/agents/assessInput";
import { factCheck } from "@/lib/agents/factCheck";
import {
  emptyGuideState,
  guidePlanToLessonFields,
  solveGuide,
} from "@/lib/agents/solveGuide";
import { solveAnswerOnly } from "@/lib/agents/solveAnswer";
import { normalizeLessonContent } from "@/lib/schemas/lesson";
import { lessonShellFields } from "@/lib/lessons/meta";
import type { AgentProgressEvent } from "@/lib/agent/progress";
import type { ExplanationMode, InputType, PreferredLanguage } from "@/lib/types";
import type { TeachingMode } from "@/lib/learner/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function detectMime(buffer: Buffer, declared?: string | null): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (declared && ALLOWED_IMAGE_MIME.has(declared)) return declared;
  return null;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (nested !== undefined) out[key] = stripUndefined(nested);
    }
    return out as T;
  }
  return value;
}

export async function POST(request: Request) {
  const encoder = new TextEncoder();

  let token;
  try {
    token = await verifyBearerToken(request);
  } catch (error) {
    const message =
      error instanceof AuthError ? error.message : "Unauthorized";
    const status = error instanceof AuthError ? error.status : 401;
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const limited = rateLimit(`lesson:${token.uid}`, 10, 60_000);
  if (!limited.ok) {
    return new Response(
      JSON.stringify({ error: "Too many lesson requests. Please wait a moment." }),
      { status: 429, headers: { "Content-Type": "application/json" } },
    );
  }

  const body = (await request.json()) as {
    question?: string;
    language?: PreferredLanguage;
    inputType?: InputType;
    explanationMode?: ExplanationMode;
    imageBase64?: string;
    mimeType?: string;
    mode?: TeachingMode;
    forceAssessProceed?: boolean;
  };

  let question = body.question || "";
  let language: PreferredLanguage = body.language || "en";
  let inputType: InputType = body.inputType || "TEXT";
  let explanationMode: ExplanationMode = body.explanationMode || "written";
  let imageBase64: string | undefined;
  let mimeType: string | undefined;

  if (body.imageBase64) {
    const bytes = Buffer.from(body.imageBase64, "base64");
    if (bytes.length > MAX_IMAGE_BYTES) {
      return new Response(
        JSON.stringify({ error: "Image must be 8MB or smaller." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }
    const detected = detectMime(bytes, body.mimeType);
    if (!detected) {
      return new Response(
        JSON.stringify({ error: "Only JPG, PNG, and WEBP images are supported." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }
    imageBase64 = body.imageBase64;
    mimeType = detected;
    if (inputType === "TEXT") inputType = "UPLOAD";
  }

  if (!question.trim() && !imageBase64) {
    return new Response(
      JSON.stringify({ error: "Provide a question or an image." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  // Visual lessons need a full explain-mode write-up for scene planning.
  const mode: TeachingMode =
    explanationMode === "video"
      ? "explain"
      : body.mode === "answer" ||
          body.mode === "guide" ||
          body.mode === "explain"
        ? body.mode
        : inferTeachingMode(question, inputType);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AgentProgressEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );
      };

      try {
        send({
          type: "status",
          message:
            mode === "answer"
              ? "Tell Answer — finding the result…"
              : mode === "guide"
                ? "Guide mode — we'll solve this step by step…"
                : "Explain mode — preparing a clear lesson…",
        });

        const [user, learner] = await Promise.all([
          getUserProfile(token.uid),
          getLearnerProfile(token.uid),
        ]);
        const learnerContext = buildLearnerContext(
          learner.profile || user?.profile,
          learner.learning || user?.learning,
        );

        if (imageBase64 && mimeType && !body.forceAssessProceed) {
          send({
            type: "status",
            message: "Checking if the photo is readable…",
          });
          const assessment = await assessInput({
            imageBase64,
            mimeType,
            caption: question,
          });
          if (!assessment.readable || assessment.confidence < 0.45) {
            send({
              type: "input_assess",
              assessment,
            } as AgentProgressEvent);
            return;
          }
          if (assessment.extractedText && !question.trim()) {
            question = assessment.extractedText;
          }
        }

        if (mode === "answer") {
          const lesson = await solveAnswerOnly({
            question: question.trim(),
            imageBase64,
            mimeType,
            language,
            inputType,
            learnerContext,
            onProgress: (event) => send(event),
          });
          const lessonId = randomUUID();
          const now = new Date().toISOString();
          const document = stripUndefined({
            lessonId,
            ...lesson,
            ...lessonShellFields({
              uid: token.uid,
              lesson,
              mode: "answer",
              explanationMode: "written",
              now,
            }),
            createdAt: now,
            clarificationNeeded: false,
          });
          await getAdminDb().collection("lessons").doc(lessonId).set(document);

          send({
            type: "lesson",
            lessonId,
            preview: {
              subject: lesson.subject,
              topic: lesson.topic,
              extractedQuestion: lesson.extractedQuestion,
              sections: (lesson.sections || []).slice(0, 1).map((s) => ({
                heading: s.heading,
                body: s.body,
              })),
              finalAnswer: lesson.finalAnswer,
              mode: "answer",
            },
          } as AgentProgressEvent);
          send({ type: "complete", lessonId });
          return;
        }

        if (mode === "guide") {
          const { plan, verificationReport } = await solveGuide({
            question: question.trim(),
            imageBase64,
            mimeType,
            language,
            inputType,
            learnerContext,
            onProgress: (event) => send(event),
          });

          const fields = guidePlanToLessonFields(plan, {
            question: question.trim(),
            inputType,
            language,
          });
          const lesson = normalizeLessonContent({
            ...fields,
            verificationReport,
          });
          const guideState = emptyGuideState(plan.steps);
          const lessonId = randomUUID();
          const now = new Date().toISOString();
          const document = stripUndefined({
            lessonId,
            ...lesson,
            guideSteps: plan.steps,
            guideState,
            verificationReport,
            ...lessonShellFields({
              uid: token.uid,
              lesson,
              mode: "guide",
              explanationMode,
              now,
            }),
            createdAt: now,
            clarificationNeeded: false,
          });
          await getAdminDb().collection("lessons").doc(lessonId).set(document);

          send({
            type: "lesson",
            lessonId,
            preview: {
              subject: lesson.subject,
              topic: lesson.topic,
              extractedQuestion: lesson.extractedQuestion,
              sections: (lesson.sections || []).slice(0, 2).map((s) => ({
                heading: s.heading,
                body: s.body,
              })),
              finalAnswer: "(unlocks after guided steps)",
              mode: "guide",
              intro: plan.intro,
            },
          } as AgentProgressEvent);
          send({ type: "complete", lessonId });
          return;
        }

        // Explain mode
        const lesson = await runTeachingAgent({
          question: question.trim(),
          imageBase64,
          mimeType,
          language,
          inputType,
          explanationMode,
          learningLevel: user?.learningLevel,
          learnerContext,
          mode: "explain",
          onProgress: (event) => send(event),
        });

        const lessonId = randomUUID();
        const now = new Date().toISOString();

        // Stream lesson ASAP; fact-check async before final write when possible.
        send({
          type: "status",
          message: "Checking key facts…",
        });

        let factCheckResult;
        try {
          const lessonText = [
            lesson.explanationIntroduction,
            ...(lesson.sections || []).map((s) => `${s.heading}\n${s.body}`),
            lesson.finalAnswer,
          ]
            .filter(Boolean)
            .join("\n\n");
          factCheckResult = await factCheck(lessonText);
        } catch (err) {
          console.warn("factCheck failed", err);
          factCheckResult = { claims: [] };
        }

        const verificationReport = {
          items: [
            {
              label: "Lesson structured",
              ok: Boolean(lesson.sections?.length),
            },
            {
              label: "Answer status",
              ok:
                lesson.verificationStatus === "VERIFIED" ||
                lesson.verificationStatus === "PARTIALLY_VERIFIED",
            },
            {
              label: "Fact check",
              ok:
                !factCheckResult.claims.length ||
                factCheckResult.claims.every((c) => c.ok),
            },
          ],
          summary: lesson.verificationStatus,
        };

        const document = stripUndefined({
          lessonId,
          ...lesson,
          keyIdeas: lesson.keyIdeas || [],
          factCheck: factCheckResult,
          verificationReport,
          ...lessonShellFields({
            uid: token.uid,
            lesson,
            mode: "explain",
            explanationMode,
            now,
          }),
          createdAt: now,
          clarificationNeeded:
            lesson.verificationStatus === "NEEDS_CLARIFICATION",
        });
        await getAdminDb().collection("lessons").doc(lessonId).set(document);
        send({
          type: "lesson",
          lessonId,
          preview: {
            subject: lesson.subject,
            topic: lesson.topic,
            extractedQuestion: lesson.extractedQuestion,
            sections: (lesson.sections || []).slice(0, 4).map((s) => ({
              heading: s.heading,
              body: s.body,
            })),
            finalAnswer: lesson.finalAnswer,
            mode: "explain",
            keyIdeas: lesson.keyIdeas,
          },
        } as AgentProgressEvent);
        send({ type: "complete", lessonId });
      } catch (error) {
        console.error("stream lesson failed", error);
        const message =
          error instanceof Error
            ? error.message
            : "Failed to generate lesson. Please try again.";
        const friendly = /resource.?exhausted|429/i.test(message)
          ? "Gemini is busy right now. Wait a few seconds and try again."
          : /invalid_type|expected.+received|\[\s*\{\s*"code"/i.test(message)
            ? "I had trouble structuring that answer. Tap Retry, or switch to Explain mode."
            : message;
        send({ type: "error", message: friendly });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
