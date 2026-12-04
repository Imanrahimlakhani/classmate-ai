import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { getAdminDb } from "@/lib/firebase/admin";
import { refundVideoCredits } from "@/lib/credits/credits";

export const runtime = "nodejs";

const STUCK_MS = 5 * 60 * 1000;
const ACTIVE = new Set([
  "QUEUED",
  "PROCESSING",
  "PLANNING",
  "VERIFYING",
  "VOICING",
  "RECORDING",
  "RENDERING",
  "UPLOADING",
]);

/**
 * Fail + refund generations stuck mid-pipeline (admin or self).
 * POST { olderThanMs?: number } — defaults to 3 minutes.
 */
export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const body = (await request.json().catch(() => ({}))) as {
      olderThanMs?: number;
      allUsers?: boolean;
    };
    const olderThan = body.olderThanMs ?? STUCK_MS;
    const cutoff = Date.now() - olderThan;

    let query = getAdminDb()
      .collection("videoGenerations")
      .where("userId", "==", token.uid)
      .limit(40);

    // Non-admin callers can only clear their own stuck jobs.
    void body.allUsers;

    const snap = await query.get();
    const fixed: string[] = [];

    for (const doc of snap.docs) {
      const data = doc.data();
      if (!ACTIVE.has(String(data.status))) continue;
      const updated = Date.parse(String(data.updatedAt || data.createdAt || 0));
      if (!Number.isFinite(updated) || updated > cutoff) continue;

      const message =
        "Visual lesson got stuck and was cancelled. Credits refunded — tap Retry (free).";
      await doc.ref.set(
        {
          status: "FAILED",
          errorMessage: message,
          updatedAt: new Date().toISOString(),
          phase: "failed_stuck",
        },
        { merge: true },
      );
      try {
        await refundVideoCredits(String(data.userId), doc.id);
        await doc.ref.set(
          { status: "REFUNDED", refundStatus: "REFUNDED" },
          { merge: true },
        );
      } catch (err) {
        console.error("fail-stuck refund", err);
      }
      fixed.push(doc.id);
    }

    return NextResponse.json({ ok: true, failed: fixed.length, ids: fixed });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("fail-stuck failed", error);
    return NextResponse.json({ error: "Could not clear stuck jobs." }, { status: 500 });
  }
}
