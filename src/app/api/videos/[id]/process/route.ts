import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { refundVideoCredits } from "@/lib/credits/credits";
import { buildVisualLesson } from "@/lib/visual/buildVisualLesson";
import { normalizeLessonContent } from "@/lib/schemas/lesson";
import { getUserProfile } from "@/lib/credits/credits";
import { buildLearnerContext, getLearnerProfile } from "@/lib/learner/context";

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
  if (["COMPLETED", "RECORDING", "VERIFYING", "PLANNING"].includes(generation.status)) {
    // Allow retry only from QUEUED/PROCESSING/FAILED-ish; skip if actively mid-build
    // unless stuck > 3 minutes.
    if (generation.status === "COMPLETED") {
      return NextResponse.json({ ok: true, status: generation.status });
    }
    const updatedAt = Date.parse(
      String(generation.updatedAt || generation.completedAt || 0),
    );
    const stuckMs = Date.now() - (Number.isFinite(updatedAt) ? updatedAt : 0);
    if (stuckMs < 3 * 60 * 1000) {
      return NextResponse.json({ ok: true, status: generation.status });
    }
  }

  try {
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
        await setStatus(generationId, phase, {
          kind: "visual_lesson",
          phase,
        });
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
        // Clear legacy MP4 fields so clients don't wait on videoUrl.
        storagePath: null,
        videoUrl: null,
      },
      { merge: true },
    );

    return NextResponse.json({ ok: true, status: "COMPLETED" });
  } catch (error) {
    console.error("visual lesson process failed", error);
    const message =
      error instanceof Error ? error.message : "Visual lesson generation failed";
    await setStatus(generationId, "FAILED", { errorMessage: message });
    try {
      await refundVideoCredits(String(generation.userId), generationId);
    } catch (refundError) {
      console.error("refund failed", refundError);
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
