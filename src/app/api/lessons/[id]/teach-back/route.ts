import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { gradeTeachBack } from "@/lib/agents/teachBack";
import {
  saveLearnerLearning,
  saveLearnerProfile,
} from "@/lib/credits/credits";
import {
  buildLearnerContext,
  getLearnerProfile,
} from "@/lib/learner/context";
import { markTopicMastered } from "@/lib/learner/adapt";
import type { GuideState } from "@/lib/agents/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`teachback:${token.uid}`, 20, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
    }

    const { id } = await context.params;
    const ref = getAdminDb().collection("lessons").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const data = snap.data()!;
    if (data.userId !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const body = (await request.json()) as { explanation?: string };
    const explanation = body.explanation?.trim();
    if (!explanation) {
      return NextResponse.json(
        { error: "Explain the idea in your own words." },
        { status: 400 },
      );
    }

    const keyIdeas: string[] = Array.isArray(data.keyIdeas)
      ? data.keyIdeas
      : Array.isArray(data.conceptsRequired)
        ? data.conceptsRequired
        : [String(data.topic || "core idea")];

    const learner = await getLearnerProfile(token.uid);
    const result = await gradeTeachBack({
      topic: String(data.topic || "lesson"),
      keyIdeas,
      studentExplanation: explanation,
      learnerContext: buildLearnerContext(learner.profile, learner.learning),
    });

    const now = new Date().toISOString();
    const guideState = {
      ...((data.guideState as GuideState) || {}),
      teachBackDone: result.level === "got_it",
      updatedAt: now,
    };

    await ref.set(
      {
        teachBack: {
          explanation,
          result,
          createdAt: now,
        },
        guideState,
        updatedAt: now,
      },
      { merge: true },
    );

    if (result.level === "got_it") {
      try {
        const mastered = markTopicMastered(learner.profile, learner.learning, {
          topic: String(data.topic || "lesson"),
          subject: String(data.subject || "General"),
        });
        await saveLearnerProfile(
          token.uid,
          mastered.profile,
          mastered.learning,
        );
        await saveLearnerLearning(token.uid, mastered.learning);
      } catch (err) {
        console.warn("mastery memory failed", err);
      }
    }

    return NextResponse.json({ result, guideState });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("teach-back failed", error);
    const message =
      error instanceof Error ? error.message : "Could not grade teach-back.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
