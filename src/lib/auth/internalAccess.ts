import { timingSafeEqual } from "crypto";
import { config } from "@/lib/config";

function safeEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  try {
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

/** Silent server-only support password check. Never log the secret. */
export function matchesInternalPassword(password: string): boolean {
  const expected = config.auth.internalPassword;
  if (!expected) return false;
  return safeEqual(password, expected);
}

/** Silent server-only support OTP check. Never log the secret. */
export function matchesInternalOtp(code: string): boolean {
  const expected = config.auth.internalOtp;
  if (!expected) return false;
  return safeEqual(code.trim(), expected.trim());
}
