import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { pickNextReexplainStyle, reexplainLesson } from "@/lib/agents/reexplain";
import { saveLearnerLearning } from "@/lib/credits/credits";
import {
  buildLearnerContext,
  getLearnerProfile,
} from "@/lib/learner/context";
import { rememberStyleTried } from "@/lib/learner/adapt";
import type { ReexplainStyle } from "@/lib/agents/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`reexplain:${token.uid}`, 15, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many re-explain requests." }, { status: 429 });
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

    const body = (await request.json()) as { style?: ReexplainStyle };
    const learner = await getLearnerProfile(token.uid);
    const topic = String(data.topic || "lesson");
    const style =
      body.style ||
      pickNextReexplainStyle({
        profile: learner.profile,
        learning: learner.learning,
        topic,
      });

    const summary = [
      data.explanationIntroduction,
      ...((data.sections as Array<{ heading: string; body: string }>) || []).map(
        (s) => `## ${s.heading}\n${s.body}`,
      ),
    ]
      .filter(Boolean)
      .join("\n\n");

    const rewritten = await reexplainLesson({
      style,
      lessonSummary: summary || String(data.finalAnswer || ""),
      finalAnswer: String(data.finalAnswer || ""),
      learnerContext: buildLearnerContext(learner.profile, learner.learning),
      topic,
    });

    const learning = rememberStyleTried(learner.learning, topic, style);
    try {
      await saveLearnerLearning(token.uid, learning);
    } catch {
      // non-fatal
    }

    const now = new Date().toISOString();
    const history = Array.isArray(data.reexplainHistory)
      ? data.reexplainHistory
      : [];
    await ref.set(
      {
        reexplainHistory: [
          ...history,
          {
            style: rewritten.style,
            opener: rewritten.opener,
            content: rewritten.content,
            createdAt: now,
          },
        ].slice(-8),
        latestReexplain: {
          style: rewritten.style,
          opener: rewritten.opener,
          content: rewritten.content,
          createdAt: now,
        },
        updatedAt: now,
      },
      { merge: true },
    );

    return NextResponse.json({
      style: rewritten.style,
      opener: rewritten.opener,
      content: rewritten.content,
      suggestVisual: rewritten.style === "visual_lesson",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("reexplain failed", error);
    const message =
      error instanceof Error ? error.message : "Could not re-explain.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
