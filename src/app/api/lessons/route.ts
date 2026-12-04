import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { runTeachingAgent } from "@/lib/gemini/agent";
import { rateLimit } from "@/lib/rate-limit";
import { ALLOWED_IMAGE_MIME, MAX_IMAGE_BYTES } from "@/lib/config";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";
import { inferTeachingMode } from "@/lib/agents/classify";
import {
  emptyGuideState,
  guidePlanToLessonFields,
  solveGuide,
} from "@/lib/agents/solveGuide";
import { normalizeLessonContent } from "@/lib/schemas/lesson";
import { buildLessonListMeta, lessonShellFields } from "@/lib/lessons/meta";
import type { ExplanationMode, InputType, PreferredLanguage } from "@/lib/types";
import type { TeachingMode } from "@/lib/learner/types";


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

export async function GET(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    // Avoid composite-index requirement: filter then sort in memory.
    const snap = await getAdminDb()
      .collection("lessons")
      .where("userId", "==", token.uid)
      .limit(50)
      .get();

    const lessons = snap.docs
      .map((doc) => {
        const data = doc.data();
        const meta = buildLessonListMeta(data);
        return {
          lessonId: data.lessonId || doc.id,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
          originalQuestion: data.originalQuestion || data.extractedQuestion || "",
          subject: meta.subject,
          topic: meta.topic || data.topic || "",
          difficulty: data.difficulty || "",
          language: data.language,
          title: meta.title,
          summary: meta.summary,
          status: meta.status,
          masteryScore: meta.masteryScore,
          verified: meta.verified,
          mode: meta.mode,
          thumbnail: meta.thumbnail,
          saved: meta.saved,
          uid: meta.uid,
        };
      })
      .sort((a, b) =>
        String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      )
      .slice(0, 60);
    return NextResponse.json({ lessons });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("list lessons failed", error);
    return NextResponse.json({ error: "Failed to list lessons." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`lesson:${token.uid}`, 10, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many lesson requests. Please wait a moment." },
        { status: 429 },
      );
    }

    const contentType = request.headers.get("content-type") || "";
    let question = "";
    let language: PreferredLanguage = "en";
    let inputType: InputType = "TEXT";
    let explanationMode: ExplanationMode = "written";
    let imageBase64: string | undefined;
    let mimeType: string | undefined;
    let requestedMode: TeachingMode | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      question = String(form.get("question") || "");
      language = (String(form.get("language") || "en") as PreferredLanguage) || "en";
      inputType = (String(form.get("inputType") || "TEXT") as InputType) || "TEXT";
      explanationMode =
        (String(form.get("explanationMode") || "written") as ExplanationMode) ||
        "written";
      const modeField = String(form.get("mode") || "");
      if (
        modeField === "answer" ||
        modeField === "guide" ||
        modeField === "explain"
      ) {
        requestedMode = modeField as TeachingMode;
      }
      const file = form.get("image");
      if (file && typeof file !== "string") {
        const bytes = Buffer.from(await file.arrayBuffer());
        if (bytes.length > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { error: "Image must be 8MB or smaller." },
            { status: 400 },
          );
        }
        const detected = detectMime(bytes, file.type);
        if (!detected) {
          return NextResponse.json(
            { error: "Only JPG, PNG, and WEBP images are supported." },
            { status: 400 },
          );
        }
        imageBase64 = bytes.toString("base64");
        mimeType = detected;
        if (inputType === "TEXT") inputType = "UPLOAD";
      }
    } else {
      const body = (await request.json()) as {
        question?: string;
        language?: PreferredLanguage;
        inputType?: InputType;
        explanationMode?: ExplanationMode;
        imageBase64?: string;
        mimeType?: string;
        mode?: TeachingMode;
      };
      question = body.question || "";
      language = body.language || "en";
      inputType = body.inputType || "TEXT";
      explanationMode = body.explanationMode || "written";
      requestedMode = body.mode;
      if (body.imageBase64) {
        const bytes = Buffer.from(body.imageBase64, "base64");
        if (bytes.length > MAX_IMAGE_BYTES) {
          return NextResponse.json(
            { error: "Image must be 8MB or smaller." },
            { status: 400 },
          );
        }
        const detected = detectMime(bytes, body.mimeType);
        if (!detected) {
          return NextResponse.json(
            { error: "Only JPG, PNG, and WEBP images are supported." },
            { status: 400 },
          );
        }
        imageBase64 = body.imageBase64;
        mimeType = detected;
        if (inputType === "TEXT") inputType = "UPLOAD";
      }
    }

    if (!question.trim() && !imageBase64) {
      return NextResponse.json(
        { error: "Provide a question or an image." },
        { status: 400 },
      );
    }

    const [profile, learner] = await Promise.all([
      getUserProfile(token.uid),
      getLearnerProfile(token.uid),
    ]);
    const learnerContext = buildLearnerContext(
      learner.profile || profile?.profile,
      learner.learning || profile?.learning,
    );
    const mode: TeachingMode =
      requestedMode === "answer" ||
      requestedMode === "guide" ||
      requestedMode === "explain"
        ? requestedMode
        : inferTeachingMode(question, inputType);

    const lessonId = randomUUID();
    const now = new Date().toISOString();

    if (mode === "answer") {
      const { solveAnswerOnly } = await import("@/lib/agents/solveAnswer");
      const lesson = await solveAnswerOnly({
        question: question.trim(),
        imageBase64,
        mimeType,
        language,
        inputType,
        learnerContext,
      });
      const document = {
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
      };
      await getAdminDb().collection("lessons").doc(lessonId).set(document);
      return NextResponse.json({ lesson: document });
    }

    if (mode === "guide") {
      const { plan, verificationReport } = await solveGuide({
        question: question.trim(),
        imageBase64,
        mimeType,
        language,
        inputType,
        learnerContext,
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
      const document = {
        lessonId,
        ...lesson,
        guideSteps: plan.steps,
        guideState: emptyGuideState(plan.steps),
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
      };
      await getAdminDb().collection("lessons").doc(lessonId).set(document);
      return NextResponse.json({ lesson: document });
    }

    const lesson = await runTeachingAgent({
      question: question.trim(),
      imageBase64,
      mimeType,
      language,
      inputType,
      explanationMode,
      learningLevel: profile?.learningLevel,
      learnerContext,
      mode: "explain",
    });

    const document = {
      lessonId,
      ...lesson,
      ...lessonShellFields({
        uid: token.uid,
        lesson,
        mode: "explain",
        explanationMode,
        now,
      }),
      createdAt: now,
      clarificationNeeded: lesson.verificationStatus === "NEEDS_CLARIFICATION",
    };

    await getAdminDb().collection("lessons").doc(lessonId).set(document);

    return NextResponse.json({ lesson: document });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("create lesson failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to generate lesson. Please try again.",
      },
      { status: 500 },
    );
  }
}
