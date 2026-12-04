import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/config";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext } from "@/lib/learner/context";
import type { AgentProgressEvent } from "@/lib/agent/progress";
import type { ExplanationMode, InputType, PreferredLanguage } from "@/lib/types";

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

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AgentProgressEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
        );
      };

      try {
        const profile = await getUserProfile(token.uid);
        const lesson = await runTeachingAgent({
          question: question.trim(),
          imageBase64,
          mimeType,
          language,
          inputType,
          explanationMode,
          learningLevel: profile?.learningLevel,
          learnerContext: buildLearnerContext(profile?.profile),
          onProgress: (event) => send(event),
        });

        const lessonId = randomUUID();
        const now = new Date().toISOString();
        const document = stripUndefined({
          lessonId,
          userId: token.uid,
          ...lesson,
          createdAt: now,
          updatedAt: now,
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
          },
        });
        send({ type: "complete", lessonId });
      } catch (error) {
        console.error("stream lesson failed", error);
        const message =
          error instanceof Error
            ? error.message
            : "Failed to generate lesson. Please try again.";
        const friendly = /resource.?exhausted|429/i.test(message)
          ? "Gemini is busy right now. Wait a few seconds and try again."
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
