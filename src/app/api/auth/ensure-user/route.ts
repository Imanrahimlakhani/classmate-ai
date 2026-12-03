import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { ensureUserWithBonus } from "@/lib/credits/credits";


export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const body = (await request.json().catch(() => ({}))) as {
      displayName?: string;
      photoURL?: string;
    };

    const profile = await ensureUserWithBonus({
      uid: token.uid,
      email: token.email || "",
      displayName: body.displayName || token.name || null,
      photoURL: body.photoURL || token.picture || null,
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
