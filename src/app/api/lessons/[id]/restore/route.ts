import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const token = await verifyBearerToken(request);
    const { id } = await context.params;
    const body = (await request.json()) as { lesson?: Record<string, unknown> };
    const lesson = body.lesson;
    if (!lesson || typeof lesson !== "object") {
      return NextResponse.json({ error: "lesson payload required." }, { status: 400 });
    }
    if (lesson.userId !== token.uid && lesson.uid !== token.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const doc = {
      ...lesson,
      lessonId: id,
      userId: token.uid,
      uid: token.uid,
      updatedAt: new Date().toISOString(),
    };
    await getAdminDb().collection("lessons").doc(id).set(doc);
    return NextResponse.json({ ok: true, lesson: doc });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Failed to restore lesson." }, { status: 500 });
  }
}
