import { NextResponse } from "next/server";
import { AuthError, verifyBearerToken } from "@/lib/auth/verify-request";
import {
  generateOtpCode,
  getActiveOtp,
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
        { error: "Too many code requests. Wait a minute.", resendAfterMs: 60_000 },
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

    const profile = await getUserProfile(token.uid);
    if (profile?.emailVerified) {
      return NextResponse.json({
        alreadyVerified: true,
        maskedEmail: maskEmail(email),
      });
    }

    const body = (await request.json().catch(() => ({}))) as {
      forceResend?: boolean;
    };

    const active = await getActiveOtp(token.uid);
    const now = Date.now();

    // If a valid code was already sent recently, don't mint/send another
    // (stops OTP spam on every login / page remount).
    if (active && !body.forceResend) {
      const last = active.lastSentAt ? new Date(active.lastSentAt).getTime() : 0;
      const remaining = Math.max(
        0,
        config.auth.resendCooldownMs - (now - last),
      );
      return NextResponse.json({
        ok: true,
        alreadySent: true,
        maskedEmail: maskEmail(email),
        expiresAt: active.expiresAt,
        resendAfterMs: remaining || config.auth.resendCooldownMs,
      });
    }

    const code = generateOtpCode();
    let store;
    try {
      store = await storeOtp({
        uid: token.uid,
        email,
        code,
        reuseExisting: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      const remaining =
        err && typeof err === "object" && "remainingCooldownMs" in err
          ? Number((err as { remainingCooldownMs?: number }).remainingCooldownMs)
          : config.auth.resendCooldownMs;
      if (msg === "OTP_LOCKED") {
        return NextResponse.json(
          { error: "Too many attempts. Try again in 15 minutes." },
          { status: 429 },
        );
      }
      if (msg === "OTP_RESEND_WAIT") {
        return NextResponse.json(
          {
            error: `Please wait ${Math.ceil(remaining / 1000)}s before requesting another code.`,
            resendAfterMs: remaining,
          },
          { status: 429 },
        );
      }
      throw err;
    }

    const sent = await sendOtpEmail({ to: email, code });

    const showDevOtp =
      process.env.NODE_ENV === "development" &&
      process.env.DEV_SHOW_OTP === "true";

    return NextResponse.json({
      ok: true,
      maskedEmail: maskEmail(email),
      expiresAt: store.expiresAt,
      resendAfterMs: store.resendAfterMs,
      mode: sent.mode,
      devCode:
        showDevOtp && sent.mode === "firebase_link_fallback" ? code : undefined,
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
