"use client";

import { AuthGate } from "@/components/auth/AuthGate";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { Logo } from "@/components/brand/Logo";
import { useAuth } from "@/components/providers/AuthProvider";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Spinner } from "@/components/ui/Spinner";

function OnboardingInner() {
  const { user, profile } = useAuth();
  const params = useSearchParams();
  const reopen = params.get("edit") === "1";

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_10%_0%,#e0f2fe,transparent_40%),radial-gradient(circle_at_90%_10%,#fef3c7,transparent_35%),var(--background)]">
      <header className="px-4 py-4 flex justify-center">
        <Logo href="/dashboard" size="sm" />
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
      <Suspense
        fallback={
          <div className="flex min-h-[50vh] items-center justify-center">
            <Spinner label="Loading onboarding" />
          </div>
        }
      >
        <OnboardingInner />
      </Suspense>
    </AuthGate>
  );
}
