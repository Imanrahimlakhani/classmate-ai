import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { rateLimit } from "@/lib/rate-limit";
import {
  generatePlacementQuestions,
  gradePlacementAnswer,
  summarizePlacement,
} from "@/lib/learner/placement";
import {
  getUserProfile,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import { emptyLearnerProfile } from "@/lib/learner/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`placement:${token.uid}`, 8, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many placement requests." }, { status: 429 });
    }

    const body = (await request.json()) as {
      action?: "generate" | "finish";
      grade?: string;
      hardSubjects?: string[];
      language?: string;
      subject?: string;
      answers?: Array<{
        prompt: string;
        expectedAnswer: string;
        studentAnswer: string;
        difficulty: string;
      }>;
      draftProfile?: Record<string, unknown>;
    };

    if (body.action === "generate") {
      const questions = await generatePlacementQuestions({
        grade: body.grade || "Class 6",
        hardSubjects: body.hardSubjects || ["Math"],
        language: body.language || "en",
      });
      return NextResponse.json({ questions });
    }

    if (body.action === "finish") {
      const answers = (body.answers || []).map((a) => ({
        ...a,
        correct: gradePlacementAnswer(a.expectedAnswer, a.studentAnswer),
      }));
      const subject = body.subject || body.hardSubjects?.[0] || "Math";
      const summary = await summarizePlacement({
        grade: body.grade || "Class 6",
        subject,
        language: body.language || "en",
        answers,
      });

      const existing = await getUserProfile(token.uid);
      const draft = emptyLearnerProfile({
        ...(existing?.profile || {}),
        ...(body.draftProfile as object),
        levels: {
          ...(existing?.profile?.levels || {}),
          ...summary.estimatedLevels,
        },
        strengths: summary.strengths,
        gaps: summary.gaps,
        onboardingCompleted: true,
      } as never);

      const user = await saveLearnerProfile(token.uid, draft);
      return NextResponse.json({
        result: summary,
        graded: answers,
        profile: user.profile,
      });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("placement failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Placement check failed.",
      },
      { status: 500 },
    );
  }
}
