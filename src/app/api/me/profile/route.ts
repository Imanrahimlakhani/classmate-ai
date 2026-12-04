import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import {
  getUserProfile,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import {
  emptyLearnerProfile,
  type LearnerProfile,
} from "@/lib/learner/types";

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
      hardSubjects: Array.isArray(body.hardSubjects) ? body.hardSubjects.map(String) : [],
      likedSubjects: Array.isArray(body.likedSubjects) ? body.likedSubjects.map(String) : [],
      learningStyles: Array.isArray(body.learningStyles)
        ? body.learningStyles.map(String)
        : ["steps"],
      interests: Array.isArray(body.interests) ? body.interests.map(String) : [],
      levels:
        body.levels && typeof body.levels === "object"
          ? (body.levels as Record<string, string>)
          : {},
      gaps: Array.isArray(body.gaps) ? body.gaps.map(String) : [],
      strengths: Array.isArray(body.strengths) ? body.strengths.map(String) : [],
      accessibility: {
        readAloud: Boolean(body.accessibility?.readAloud),
        biggerText: Boolean(body.accessibility?.biggerText),
        simplerWords: Boolean(body.accessibility?.simplerWords),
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
