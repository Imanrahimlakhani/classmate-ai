"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";
import { hasCompletedOnboarding } from "@/lib/learner/types";

export function AuthGate({
  children,
  allowIncompleteProfile = false,
}: {
  children: React.ReactNode;
  /** Onboarding page must not redirect to itself. */
  allowIncompleteProfile?: boolean;
}) {
  const { user, loading, profile } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
      return;
    }
    if (
      !loading &&
      user &&
      !allowIncompleteProfile &&
      profile &&
      !hasCompletedOnboarding(profile.profile) &&
      pathname !== "/onboarding"
    ) {
      router.replace("/onboarding");
    }
  }, [loading, user, profile, router, allowIncompleteProfile, pathname]);

  if (loading || (user && !profile)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner label="Checking sign-in" />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (
    !allowIncompleteProfile &&
    profile &&
    !hasCompletedOnboarding(profile.profile) &&
    pathname !== "/onboarding"
  ) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner label="Setting up your teacher" />
      </div>
    );
  }

  return <>{children}</>;
}
