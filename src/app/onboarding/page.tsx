"use client";

import { AuthGate } from "@/components/auth/AuthGate";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";

function OnboardingInner() {
  const { user, profile } = useAuth();
  const params = useSearchParams();
  const reopen = params.get("edit") === "1";

  return (
    <div className="min-h-screen brand-atmosphere">
      <header className="px-4 py-4 flex justify-center">
        <Logo href="/app" size="sm" />
      </header>
      <OnboardingFlow
        initialName={
          profile?.profile?.nickname ||
          profile?.displayName ||
          user?.displayName ||
          undefined
        }
        reopen={reopen}
      />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <AuthGate allowIncompleteProfile>
      <Suspense fallback={<AuthLoadingSkeleton label="Loading onboarding" />}>
        <OnboardingInner />
      </Suspense>
    </AuthGate>
  );
}
