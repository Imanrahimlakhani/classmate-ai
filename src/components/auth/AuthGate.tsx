"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
import { Button } from "@/components/ui/Button";
import { resolveAuthDestination } from "@/lib/auth/post-auth";

function isVerified(
  user: NonNullable<ReturnType<typeof useAuth>["user"]>,
  profile: ReturnType<typeof useAuth>["profile"],
) {
  return (
    user.emailVerified ||
    user.providerData.some((p) => p.providerId === "google.com") ||
    Boolean(profile?.emailVerified)
  );
}

export function AuthGate({
  children,
  allowIncompleteProfile = false,
  allowUnverified = false,
}: {
  children: React.ReactNode;
  /** Onboarding page must not redirect to itself. */
  allowIncompleteProfile?: boolean;
  /** Verify-email page must not redirect to itself. */
  allowUnverified?: boolean;
}) {
  const { user, loading, profile, error, refreshProfile } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [profileWaitExpired, setProfileWaitExpired] = useState(false);

  useEffect(() => {
    if (!(user && !profile) || loading) {
      setProfileWaitExpired(false);
      return;
    }
    const t = window.setTimeout(() => setProfileWaitExpired(true), 5_000);
    return () => window.clearTimeout(t);
  }, [user, profile, loading]);

  useEffect(() => {
    if (loading || !user) {
      if (!loading && !user) router.replace("/login");
      return;
    }

    // Never decide verify/onboarding until Firestore profile is loaded
    // (or we've timed out / errored). Avoids OTP + onboarding on every login.
    if (!profile && !profileWaitExpired && !error) return;

    if (!isVerified(user, profile) && !allowUnverified) {
      if (pathname !== "/verify-email") router.replace("/verify-email");
      return;
    }

    const destination = resolveAuthDestination(user, profile);
    if (
      destination === "/onboarding" &&
      !allowIncompleteProfile &&
      pathname !== "/onboarding"
    ) {
      router.replace("/onboarding");
    }
  }, [
    loading,
    user,
    profile,
    router,
    allowIncompleteProfile,
    allowUnverified,
    pathname,
    profileWaitExpired,
    error,
  ]);

  if (loading) {
    return <AuthLoadingSkeleton />;
  }

  if (!user) {
    return <AuthLoadingSkeleton label="Redirecting to log in" />;
  }

  if (!profile && !profileWaitExpired && !error) {
    return <AuthLoadingSkeleton label="Loading your profile" />;
  }

  if (!profile && (error || profileWaitExpired)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-foreground-muted">
          {error || "Could not load your profile. Check your connection."}
        </p>
        <Button type="button" onClick={() => void refreshProfile()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!isVerified(user, profile) && !allowUnverified) {
    return <AuthLoadingSkeleton label="Email verification required" />;
  }

  const destination = resolveAuthDestination(user, profile);
  if (
    destination === "/onboarding" &&
    !allowIncompleteProfile &&
    pathname !== "/onboarding"
  ) {
    return <AuthLoadingSkeleton label="Setting up your teacher" />;
  }

  return <>{children}</>;
}
