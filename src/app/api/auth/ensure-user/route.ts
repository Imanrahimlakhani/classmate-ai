import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { ensureUserWithBonus } from "@/lib/credits/credits";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`ensure-user:${token.uid}`, 40, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many requests. Try again shortly." },
        { status: 429 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      displayName?: string;
      name?: string;
      photoURL?: string;
    };

    const displayName =
      body.name?.trim() ||
      body.displayName?.trim() ||
      token.name ||
      null;

    const profile = await ensureUserWithBonus({
      uid: token.uid,
      email: token.email || "",
      displayName,
      photoURL: body.photoURL || token.picture || null,
      emailVerified: Boolean(token.email_verified),
    });

    return NextResponse.json({ profile });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("ensure-user failed", error);
    return NextResponse.json(
      { error: "Failed to ensure user profile." },
      { status: 500 },
    );
  }
}
