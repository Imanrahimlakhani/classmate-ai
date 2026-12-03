import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import { config } from "@/lib/config";
import { topUpCredits } from "@/lib/credits/credits";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`topup:${token.uid}`, 20, 60_000);
    if (!limited.ok) {
      return NextResponse.json({ error: "Too many top-up requests." }, { status: 429 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      amount?: number;
    };
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Enter a positive credit amount." }, { status: 400 });
    }
    if (amount > config.credits.maxTopUpPerRequest) {
      return NextResponse.json(
        {
          error: `Max ${config.credits.maxTopUpPerRequest} credits per top-up.`,
        },
        { status: 400 },
      );
    }

    const profile = await topUpCredits(
      token.uid,
      Math.floor(amount),
      "Demo / buildathon credit top-up",
    );

    return NextResponse.json({
      profile,
      credits: profile.credits,
      added: Math.floor(amount),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Top-up failed";
    if (message === "USER_NOT_FOUND") {
      return NextResponse.json({ error: "User profile not found." }, { status: 404 });
    }
    console.error("credit top-up failed", error);
    return NextResponse.json({ error: "Could not add credits." }, { status: 500 });
  }
}
