import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { verifyOtp } from "@/lib/auth/otp";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`otp-verify:${token.uid}`, 20, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
    }

    const body = (await request.json()) as { code?: string };
    const code = body.code?.trim() || "";
    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter the 6-digit code." },
        { status: 400 },
      );
    }

    const result = await verifyOtp({ uid: token.uid, code });
    if (!result.ok) {
      const map: Record<string, string> = {
        NO_CODE: "Request a new code first.",
        EXPIRED: "That code expired. Request a new one.",
        INVALID: "That code doesn't match. Try again.",
        LOCKED: "Too many attempts. Locked for 15 minutes.",
      };
      return NextResponse.json(
        {
          error: map[result.reason] || "Could not verify code.",
          remainingAttempts: result.remainingAttempts,
        },
        { status: result.reason === "LOCKED" ? 429 : 400 },
      );
    }

    return NextResponse.json({ ok: true, emailVerified: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("otp verify failed", error);
    return NextResponse.json(
      { error: "Could not verify code." },
      { status: 500 },
    );
  }
}
