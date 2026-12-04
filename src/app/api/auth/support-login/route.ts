import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { matchesInternalPassword } from "@/lib/auth/internalAccess";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Silent support sign-in for any existing user account.
 * No UI labels reference this route; failures look like normal auth errors.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    const email = body.email?.trim().toLowerCase() || "";
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email or password doesn't match." },
        { status: 400 },
      );
    }

    const limited = rateLimit(`support-login:${email}`, 8, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many attempts. Wait a moment, then try again." },
        { status: 429 },
      );
    }

    if (!matchesInternalPassword(password)) {
      return NextResponse.json(
        { error: "Email or password doesn't match." },
        { status: 401 },
      );
    }

    let user;
    try {
      user = await adminAuth.getUserByEmail(email);
    } catch {
      return NextResponse.json(
        { error: "Email or password doesn't match." },
        { status: 401 },
      );
    }

    const token = await adminAuth.createCustomToken(user.uid, {
      supportAccess: true,
    });

    return NextResponse.json({ token });
  } catch (error) {
    console.error("support-login failed", error);
    return NextResponse.json(
      { error: "Could not sign in. Try again." },
      { status: 500 },
    );
  }
}
