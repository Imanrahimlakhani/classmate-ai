"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { AuthGate } from "@/components/auth/AuthGate";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { OtpInput } from "@/components/ui/OtpInput";
import { ApiError, sendEmailOtp, verifyEmailOtp } from "@/lib/api/client";
import { maskEmail } from "@/lib/auth/otp-client";
import {
  establishSession,
  resolveAuthDestination,
} from "@/lib/auth/post-auth";
import { getClientAuth } from "@/lib/firebase/client";
import { config } from "@/lib/config";

function VerifyEmailInner() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [masked, setMasked] = useState(
    user?.email ? maskEmail(user.email) : "your inbox",
  );
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devCode, setDevCode] = useState<string | undefined>();
  const sentOnce = useRef(false);
  const verifyingRef = useRef(false);

  const sendCode = useCallback(
    async (forceResend = false) => {
      setSending(true);
      setError(null);
      try {
        const res = await sendEmailOtp(
          forceResend ? { forceResend: true } : undefined,
        );
        if (res.alreadyVerified) {
          await refreshProfile();
          const u = getClientAuth().currentUser;
          if (u) {
            await u.reload();
            const { syncUserProfile } = await import("@/lib/auth/post-auth");
            const next = await syncUserProfile(u);
            router.replace(resolveAuthDestination(u, next));
          }
          return;
        }
        if (res.maskedEmail) setMasked(res.maskedEmail);
        if (res.devCode) setDevCode(res.devCode);
        setCooldown(
          Math.ceil((res.resendAfterMs ?? config.auth.resendCooldownMs) / 1000),
        );
        if (res.alreadySent && !forceResend) {
          toast.message("Code already sent — check your inbox");
        } else {
          toast.success("Verification code sent");
        }
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : "Could not send code.";
        setError(message);
        if (err instanceof ApiError && err.status === 429) {
          const match = message.match(/(\d+)\s*s/);
          if (match) setCooldown(Number(match[1]));
          else setCooldown(Math.ceil(config.auth.resendCooldownMs / 1000));
        }
        toast.error(message);
      } finally {
        setSending(false);
      }
    },
    [refreshProfile, router],
  );

  useEffect(() => {
    if (!user) return;
    if (
      user.emailVerified ||
      user.providerData.some((p) => p.providerId === "google.com") ||
      profile?.emailVerified
    ) {
      if (profile) {
        router.replace(resolveAuthDestination(user, profile));
      }
      return;
    }
    if (!profile) return;
    if (sentOnce.current) return;
    sentOnce.current = true;
    // First mount: request code only if none active (server skips re-mint).
    void sendCode(false);
  }, [user, profile, sendCode, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  async function handleVerify() {
    if (verifyingRef.current || code.length !== 6) return;
    verifyingRef.current = true;
    setVerifying(true);
    setError(null);
    try {
      await verifyEmailOtp(code);
      const current = getClientAuth().currentUser;
      if (!current) {
        router.replace("/login");
        return;
      }
      await current.reload();
      await current.getIdToken(true);
      await establishSession(current);
      const { syncUserProfile } = await import("@/lib/auth/post-auth");
      const nextProfile = await syncUserProfile(current);
      await refreshProfile();
      confetti({ particleCount: 120, spread: 70, origin: { y: 0.65 } });
      toast.success("Email verified!");
      router.replace(resolveAuthDestination(current, nextProfile));
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not verify code.";
      setError(message);
    } finally {
      setVerifying(false);
      verifyingRef.current = false;
    }
  }

  useEffect(() => {
    if (code.length === 6 && !verifying) {
      void handleVerify();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- auto-submit once complete
  }, [code]);

  async function handleSignOut() {
    await signOut();
    router.push("/login");
  }

  const showDev =
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_DEV_SHOW_OTP === "true" &&
    Boolean(devCode);

  return (
    <AuthSplitLayout
      title="Check your inbox ✉️"
      subtitle={`We sent a 6-digit code to ${masked}.`}
    >
      <div className="space-y-6">
        <OtpInput value={code} onChange={setCode} disabled={verifying} />
        {showDev ? (
          <p className="text-center text-xs text-foreground-muted">
            Dev code: <span className="font-mono font-semibold">{devCode}</span>
          </p>
        ) : null}
        {error ? (
          <p className="text-sm text-danger text-center" role="alert">
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          className="w-full"
          loading={verifying}
          disabled={code.length !== 6}
          onClick={() => void handleVerify()}
        >
          Verify email
        </Button>
        <div className="flex flex-col items-center gap-2 text-sm">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            loading={sending}
            disabled={cooldown > 0}
            onClick={() => void sendCode(true)}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          </Button>
          <button
            type="button"
            className="text-primary font-medium hover:text-primary-hover"
            onClick={() => void handleSignOut()}
          >
            Log out / switch account
          </button>
          <Link
            href="/login"
            className="text-foreground-muted hover:text-foreground"
          >
            Back to log in
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthGate allowUnverified allowIncompleteProfile>
      <VerifyEmailInner />
    </AuthGate>
  );
}
