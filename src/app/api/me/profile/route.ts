import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import {
  getUserProfile,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import {
  emptyLearnerProfile,
  type LearnerProfile,
  type SubjectConfidence,
} from "@/lib/learner/types";
import { inferLearnerStage } from "@/lib/learner/stage";

function asConfidenceMap(
  value: unknown,
): Record<string, SubjectConfidence> {
  if (!value || typeof value !== "object") return {};
  const out: Record<string, SubjectConfidence> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === "confident" || v === "okay" || v === "struggling") {
      out[k] = v;
    }
  }
  return out;
}

export async function GET(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const user = await getUserProfile(token.uid);
    return NextResponse.json({
      profile: user?.profile ?? null,
      completed: Boolean(user?.profile?.onboardingCompleted),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to load learner profile." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const body = (await request.json()) as Partial<LearnerProfile>;
    const base = emptyLearnerProfile({
      ...body,
      name: String(body.name || "").trim(),
      nickname: String(body.nickname || body.name || "").trim(),
      grade: String(body.grade || "Class 6"),
      board: String(body.board || "Federal"),
      studyPath: body.studyPath ?? null,
      stage: body.stage || inferLearnerStage(body as LearnerProfile),
      hardSubjects: Array.isArray(body.hardSubjects)
        ? body.hardSubjects.map(String)
        : [],
      likedSubjects: Array.isArray(body.likedSubjects)
        ? body.likedSubjects.map(String)
        : [],
      subjectConfidence: asConfidenceMap(body.subjectConfidence),
      learningStyles: Array.isArray(body.learningStyles)
        ? body.learningStyles.map(String)
        : ["steps"],
      interests: Array.isArray(body.interests) ? body.interests.map(String) : [],
      university: body.university ? String(body.university) : null,
      program: body.program ? String(body.program) : null,
      semester: body.semester ? String(body.semester) : null,
      examGoal: body.examGoal ? String(body.examGoal) : null,
      targetDate: body.targetDate ? String(body.targetDate) : null,
      levels:
        body.levels && typeof body.levels === "object"
          ? (body.levels as Record<string, string>)
          : {},
      numericLevels:
        body.numericLevels && typeof body.numericLevels === "object"
          ? (body.numericLevels as Record<string, number>)
          : {},
      gaps: Array.isArray(body.gaps) ? body.gaps.map(String) : [],
      strengths: Array.isArray(body.strengths) ? body.strengths.map(String) : [],
      accessibility: {
        readAloud: Boolean(body.accessibility?.readAloud),
        biggerText: Boolean(
          body.accessibility?.biggerText || body.accessibility?.largeText,
        ),
        largeText: Boolean(
          body.accessibility?.largeText || body.accessibility?.biggerText,
        ),
        simplerWords: Boolean(body.accessibility?.simplerWords),
        dyslexiaFriendly: Boolean(body.accessibility?.dyslexiaFriendly),
        highContrast: Boolean(body.accessibility?.highContrast),
      },
      onboardingCompleted: true,
    });

    if (!base.nickname) {
      return NextResponse.json(
        { error: "Please tell us what to call you." },
        { status: 400 },
      );
    }

    const user = await saveLearnerProfile(token.uid, base);
    return NextResponse.json({ profile: user.profile, user });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("save learner profile failed", error);
    return NextResponse.json({ error: "Failed to save profile." }, { status: 500 });
  }
}
