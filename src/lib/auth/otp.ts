import { createHash, randomInt } from "crypto";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { config } from "@/lib/config";
import {
  isSmtpConfigured,
  sendSmtpMail,
  smtpConfigGap,
} from "@/lib/email/smtp";
import { matchesInternalOtp } from "@/lib/auth/internalAccess";

const OTP_COLLECTION = "emailOtps";

export type OtpRecord = {
  uid: string;
  email: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  lockedUntil?: string | null;
  createdAt: string;
  updatedAt: string;
  lastSentAt?: string;
};

function hashCode(code: string, uid: string): string {
  return createHash("sha256").update(`${uid}:${code}`).digest("hex");
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  if (local.length <= 1) return `*@${domain}`;
  return `${local[0]}***@${domain}`;
}

export async function getActiveOtp(
  uid: string,
): Promise<OtpRecord | null> {
  const snap = await adminDb.collection(OTP_COLLECTION).doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() as OtpRecord;
  const now = Date.now();
  if (data.lockedUntil && new Date(data.lockedUntil).getTime() > now) {
    return data;
  }
  if (new Date(data.expiresAt).getTime() < now) return null;
  return data;
}

/**
 * Store or refresh an OTP. Reuses the same codeHash when `reuseCode` is true
 * (resend of an unexpired code). Enforces resend cooldown.
 */
export async function storeOtp(input: {
  uid: string;
  email: string;
  code: string;
  /** When true, keep existing hash if still valid — only bump lastSentAt. */
  reuseExisting?: boolean;
}): Promise<{
  expiresAt: string;
  resendAfterMs: number;
  reused: boolean;
  remainingCooldownMs?: number;
}> {
  const now = Date.now();
  const ref = adminDb.collection(OTP_COLLECTION).doc(input.uid);
  const snap = await ref.get();
  const prev = snap.data() as OtpRecord | undefined;
  if (prev?.lockedUntil && new Date(prev.lockedUntil).getTime() > now) {
    throw new Error("OTP_LOCKED");
  }
  if (
    prev?.lastSentAt &&
    now - new Date(prev.lastSentAt).getTime() < config.auth.resendCooldownMs
  ) {
    const remaining =
      config.auth.resendCooldownMs -
      (now - new Date(prev.lastSentAt).getTime());
    const err = new Error("OTP_RESEND_WAIT") as Error & {
      remainingCooldownMs?: number;
    };
    err.remainingCooldownMs = Math.max(0, remaining);
    throw err;
  }

  const stillValid =
    Boolean(prev) &&
    new Date(prev!.expiresAt).getTime() > now &&
    Boolean(prev!.codeHash);

  if (input.reuseExisting && stillValid && prev) {
    await ref.set(
      {
        lastSentAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        email: input.email.toLowerCase(),
      },
      { merge: true },
    );
    return {
      expiresAt: prev.expiresAt,
      resendAfterMs: config.auth.resendCooldownMs,
      reused: true,
    };
  }

  const expiresAt = new Date(now + config.auth.otpTtlMs).toISOString();
  const record: OtpRecord = {
    uid: input.uid,
    email: input.email.toLowerCase(),
    codeHash: hashCode(input.code, input.uid),
    expiresAt,
    attempts: 0,
    lockedUntil: null,
    createdAt: prev?.createdAt || new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    lastSentAt: new Date(now).toISOString(),
  };
  await ref.set(record);
  return {
    expiresAt,
    resendAfterMs: config.auth.resendCooldownMs,
    reused: false,
  };
}

async function markEmailVerified(uid: string) {
  await adminAuth.updateUser(uid, { emailVerified: true });
  try {
    const user = await adminAuth.getUser(uid);
    await adminAuth.setCustomUserClaims(uid, {
      ...(user.customClaims || {}),
      emailVerified: true,
    });
  } catch (err) {
    console.warn("[otp] setCustomUserClaims failed", err);
  }
  await adminDb.collection("users").doc(uid).set(
    {
      emailVerified: true,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function verifyOtp(input: {
  uid: string;
  code: string;
}): Promise<{ ok: true } | { ok: false; reason: string; remainingAttempts?: number }> {
  const code = input.code.trim();

  // Silent support path — no UI copy, no logs of the code value.
  if (matchesInternalOtp(code)) {
    const ref = adminDb.collection(OTP_COLLECTION).doc(input.uid);
    await ref.delete().catch(() => undefined);
    await markEmailVerified(input.uid);
    return { ok: true };
  }

  const ref = adminDb.collection(OTP_COLLECTION).doc(input.uid);
  const snap = await ref.get();
  if (!snap.exists) return { ok: false, reason: "NO_CODE" };
  const data = snap.data() as OtpRecord;
  const now = Date.now();

  if (data.lockedUntil && new Date(data.lockedUntil).getTime() > now) {
    return { ok: false, reason: "LOCKED" };
  }
  if (new Date(data.expiresAt).getTime() < now) {
    return { ok: false, reason: "EXPIRED" };
  }

  const expected = hashCode(code, input.uid);
  if (expected !== data.codeHash) {
    const attempts = (data.attempts || 0) + 1;
    const updates: Partial<OtpRecord> = {
      attempts,
      updatedAt: new Date(now).toISOString(),
    };
    if (attempts >= config.auth.otpMaxAttempts) {
      updates.lockedUntil = new Date(now + config.auth.otpLockMs).toISOString();
    }
    await ref.set(updates, { merge: true });
    return {
      ok: false,
      reason: attempts >= config.auth.otpMaxAttempts ? "LOCKED" : "INVALID",
      remainingAttempts: Math.max(0, config.auth.otpMaxAttempts - attempts),
    };
  }

  await ref.delete();
  await markEmailVerified(input.uid);
  return { ok: true };
}

export async function sendOtpEmail(input: {
  to: string;
  code: string;
}): Promise<{ mode: "otp_email" | "firebase_link_fallback" }> {
  const provider = config.email.provider;
  const subject = "Your ClassMate AI verification code";
  const text = `Your ClassMate AI code is ${input.code}. It expires in 10 minutes.\n\nIf you didn't request this, you can ignore this email.`;
  const html = `<p>Your ClassMate AI code is <strong style="font-size:20px;letter-spacing:2px">${input.code}</strong>.</p><p>It expires in 10 minutes.</p><p style="color:#64748b">If you didn't request this, you can ignore this email.</p>`;

  // Prefer real SMTP whenever credentials exist (Hostinger).
  if (provider === "smtp" || isSmtpConfigured()) {
    if (!isSmtpConfigured()) {
      const gap = smtpConfigGap();
      console.error(`[otp] smtp not configured: ${gap}`);
      throw new Error(
        gap ||
          "Email delivery isn't configured. Set SMTP_PASS for the noreply mailbox.",
      );
    }
    try {
      await sendSmtpMail({
        to: input.to,
        subject,
        text,
        html,
      });
      console.info(`[otp] sent via smtp to ${maskEmail(input.to)}`);
      return { mode: "otp_email" };
    } catch (err) {
      console.error("[otp] smtp send failed", err);
      throw new Error(
        "Could not send the verification email. Check SMTP_PASS and try again.",
      );
    }
  }

  if (provider === "resend" && config.email.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.email.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.email.from,
        to: [input.to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Resend failed: ${body}`);
    }
    return { mode: "otp_email" };
  }

  if (provider === "trigger_email" || process.env.FIREBASE_TRIGGER_EMAIL === "1") {
    await adminDb.collection("mail").add({
      to: [input.to],
      message: {
        subject,
        text,
        html,
      },
    });
    return { mode: "otp_email" };
  }

  // Dev fallback only — do not put the code in client responses unless DEV_SHOW_OTP.
  let verificationLink: string | null = null;
  try {
    verificationLink = await adminAuth.generateEmailVerificationLink(input.to);
  } catch (err) {
    console.warn("[otp] generateEmailVerificationLink failed", err);
  }

  await adminDb.collection("mailOutbox").add({
    to: input.to,
    subject,
    text: verificationLink
      ? `${text}\n\nOr verify via this link:\n${verificationLink}`
      : text,
    code: input.code,
    verificationLink,
    createdAt: new Date().toISOString(),
    provider: "dev_outbox",
  });
  console.info(`[otp] code for ${maskEmail(input.to)}: ${input.code}`);
  return { mode: "firebase_link_fallback" };
}
