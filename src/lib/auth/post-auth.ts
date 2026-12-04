import type { User } from "firebase/auth";
import { ensureUser } from "@/lib/api/client";
import type { UserProfile } from "@/lib/types";
import { hasCompletedOnboarding } from "@/lib/learner/types";

export type AuthDestination =
  | "/verify-email"
  | "/onboarding"
  | "/app";

export function resolveAuthDestination(
  user: User,
  profile: UserProfile | null | undefined,
): AuthDestination {
  const googleVerified =
    user.providerData.some((p) => p.providerId === "google.com") ||
    user.emailVerified;
  const verified =
    googleVerified ||
    Boolean(profile?.emailVerified) ||
    Boolean(user.emailVerified);

  if (!verified) return "/verify-email";

  const onboarded =
    Boolean(profile?.onboardingComplete) ||
    hasCompletedOnboarding(profile?.profile);

  if (!onboarded) return "/onboarding";
  return "/app";
}

export async function syncUserProfile(user: User): Promise<UserProfile> {
  return ensureUser({
    name: user.displayName,
    displayName: user.displayName,
    photoURL: user.photoURL,
  });
}

export async function establishSession(user: User): Promise<void> {
  const idToken = await user.getIdToken(true);
  await fetch("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
}
