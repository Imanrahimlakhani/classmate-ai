import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import {
  generateOtpCode,
  maskEmail,
  sendOtpEmail,
  storeOtp,
} from "@/lib/auth/otp";
import { rateLimit } from "@/lib/rate-limit";
import { config } from "@/lib/config";
import { getUserProfile } from "@/lib/credits/credits";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const token = await verifyBearerToken(request);
    const limited = rateLimit(`otp-send:${token.uid}`, 5, 60_000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Too many code requests. Wait a minute." },
        { status: 429 },
      );
    }

    const email = token.email;
    if (!email) {
      return NextResponse.json(
        { error: "No email on this account." },
        { status: 400 },
      );
    }

    if (token.email_verified) {
      return NextResponse.json({
        alreadyVerified: true,
        maskedEmail: maskEmail(email),
      });
    }

    // Firestore may already mark verified even if the ID token is stale.
    const profile = await getUserProfile(token.uid);
    if (profile?.emailVerified) {
      return NextResponse.json({
        alreadyVerified: true,
        maskedEmail: maskEmail(email),
      });
    }

    const code = generateOtpCode();
    let store;
    try {
      store = await storeOtp({ uid: token.uid, email, code });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "OTP_LOCKED") {
        return NextResponse.json(
          { error: "Too many attempts. Try again in 15 minutes." },
          { status: 429 },
        );
      }
      if (msg === "OTP_RESEND_WAIT") {
        return NextResponse.json(
          {
            error: "Please wait before requesting another code.",
            resendAfterMs: config.auth.resendCooldownMs,
          },
          { status: 429 },
        );
      }
      throw err;
    }

    const sent = await sendOtpEmail({ to: email, code });

    return NextResponse.json({
      ok: true,
      maskedEmail: maskEmail(email),
      expiresAt: store.expiresAt,
      resendAfterMs: store.resendAfterMs,
      mode: sent.mode,
      /** Dev convenience — only when using outbox fallback without real email. */
      devCode:
        process.env.NODE_ENV !== "production" &&
        sent.mode === "firebase_link_fallback"
          ? code
          : undefined,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("otp send failed", error);
    return NextResponse.json(
      { error: "Could not send verification code." },
      { status: 500 },
    );
  }
}
