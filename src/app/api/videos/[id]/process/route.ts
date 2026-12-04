import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { refundVideoCredits } from "@/lib/credits/credits";
import { buildVisualLesson } from "@/lib/visual/buildVisualLesson";
import { normalizeLessonContent } from "@/lib/schemas/lesson";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";
import { friendlyAiError } from "@/lib/ai/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function setStatus(
  generationId: string,
  status: string,
  extra: Record<string, unknown> = {},
) {
  await getAdminDb()
    .collection("videoGenerations")
    .doc(generationId)
    .set(
      { status, updatedAt: new Date().toISOString(), ...extra },
      { merge: true },
    );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const secret = request.headers.get("x-worker-secret");
  const expected = process.env.VIDEO_WORKER_SECRET || "dev-secret";
  if (secret !== expected) {
    return NextResponse.json({ error: "Unauthorized worker." }, { status: 401 });
  }

  const { id: generationId } = await context.params;
  const genRef = getAdminDb().collection("videoGenerations").doc(generationId);
  const genSnap = await genRef.get();
  if (!genSnap.exists) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const generation = genSnap.data()!;
  if (generation.status === "COMPLETED") {
    return NextResponse.json({ ok: true, status: generation.status });
  }

  // Skip if actively mid-build unless stuck > 2 minutes.
  if (["PLANNING", "VERIFYING", "VOICING", "RECORDING", "PROCESSING"].includes(generation.status)) {
    const updatedAt = Date.parse(
      String(generation.updatedAt || generation.createdAt || 0),
    );
    const stuckMs = Date.now() - (Number.isFinite(updatedAt) ? updatedAt : 0);
    if (stuckMs < 2 * 60 * 1000) {
      return NextResponse.json({ ok: true, status: generation.status });
    }
  }

  try {
    await setStatus(generationId, "QUEUED", {
      kind: "visual_lesson",
      phase: "queued",
      errorMessage: null,
    });
    await setStatus(generationId, "PROCESSING", {
      kind: "visual_lesson",
      phase: "starting",
    });

    const lessonSnap = await getAdminDb()
      .collection("lessons")
      .doc(String(generation.lessonId))
      .get();
    if (!lessonSnap.exists) {
      throw new Error("Lesson missing for visual lesson generation.");
    }
    const lessonRaw = lessonSnap.data()!;
    const lesson = normalizeLessonContent(lessonRaw);
    const user = await getUserProfile(String(generation.userId));
    const learner = await getLearnerProfile(String(generation.userId));
    const learnerContext = buildLearnerContext(
      learner.profile || user?.profile,
      learner.learning || user?.learning,
    );

    const built = await buildVisualLesson({
      lesson,
      userId: String(generation.userId),
      lessonId: String(generation.lessonId),
      generationId,
      learnerContext,
      onPhase: async (phase) => {
        const status =
          phase === "VOICING" || phase === "RECORDING"
            ? "VOICING"
            : phase === "COMPLETED"
              ? "COMPLETED"
              : phase;
        await setStatus(generationId, status, {
          kind: "visual_lesson",
          phase,
        });
      },
      onPartialPlan: async (partial, readySceneCount) => {
        await genRef.set(
          {
            status: "VOICING",
            kind: "visual_lesson",
            phase: "VOICING",
            visualPlan: partial,
            readySceneCount,
            updatedAt: new Date().toISOString(),
            // Allow early play once first scene exists
            partialReady: readySceneCount >= 1,
          },
          { merge: true },
        );
      },
    });

    const completedAt = new Date().toISOString();
    await genRef.set(
      {
        status: "COMPLETED",
        kind: "visual_lesson",
        phase: "COMPLETED",
        visualPlan: built.plan,
        completedAt,
        updatedAt: completedAt,
        durationSec: built.durationSec,
        partialReady: true,
        readySceneCount: built.plan.scenes.length,
        errorMessage: null,
        storagePath: null,
        videoUrl: null,
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, status: "COMPLETED" });
  } catch (error) {
    console.error("visual lesson process failed", error);
    const message = friendlyAiError(error);
    await setStatus(generationId, "FAILED", {
      errorMessage: message,
      phase: "failed",
    });
    try {
      await refundVideoCredits(String(generation.userId), generationId);
      await setStatus(generationId, "REFUNDED", {
        errorMessage: message,
        refundStatus: "REFUNDED",
      });
    } catch (refundError) {
      console.error("refund failed", refundError);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
