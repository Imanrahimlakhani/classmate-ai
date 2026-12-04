import { NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebase/admin";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const COOKIE = "__session";
const WEEK_MS = 60 * 60 * 24 * 5 * 1000;

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limited = rateLimit(`session:${ip}`, 30, 60_000);
  if (!limited.ok) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const body = (await request.json()) as { idToken?: string };
    if (!body.idToken) {
      return NextResponse.json({ error: "idToken required." }, { status: 400 });
    }
    const decoded = await adminAuth.verifyIdToken(body.idToken);
    const sessionCookie = await adminAuth.createSessionCookie(body.idToken, {
      expiresIn: WEEK_MS,
    });
    const res = NextResponse.json({
      ok: true,
      uid: decoded.uid,
      emailVerified: Boolean(decoded.email_verified),
    });
    res.cookies.set(COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: WEEK_MS / 1000,
    });
    return res;
  } catch (error) {
    console.error("session create failed", error);
    return NextResponse.json({ error: "Could not create session." }, { status: 401 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
