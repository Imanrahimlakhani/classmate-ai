import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const snap = await getAdminDb().collection("lessons").doc(id).get();

    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }

    const lesson = snap.data()!;
    if (lesson.userId !== token.uid && lesson.uid !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const videos = await getAdminDb()
      .collection("videoGenerations")
      .where("lessonId", "==", id)
      .where("userId", "==", token.uid)
      .get();

    return NextResponse.json({
      lesson,
      videos: videos.docs.map((d) => d.data()),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("get lesson failed", error);
    return NextResponse.json({ error: "Failed to load lesson." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const ref = getAdminDb().collection("lessons").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const data = snap.data();
    if (data?.userId !== token.uid && data?.uid !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ ok: true, deleted: data });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to delete lesson." }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const ref = getAdminDb().collection("lessons").doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    }
    const data = snap.data()!;
    if (data.userId !== token.uid && data.uid !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const body = (await request.json()) as {
      title?: string;
      saved?: boolean;
      status?: string;
    };
    const updates: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof body.title === "string" && body.title.trim()) {
      updates.title = body.title.trim().slice(0, 120);
    }
    if (typeof body.saved === "boolean") updates.saved = body.saved;
    if (
      body.status === "in_progress" ||
      body.status === "mastered" ||
      body.status === "needs_review" ||
      body.status === "saved"
    ) {
      updates.status = body.status;
    }

    await ref.set(updates, { merge: true });
    return NextResponse.json({ ok: true, lesson: { ...data, ...updates } });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to update lesson." }, { status: 500 });
  }
}
