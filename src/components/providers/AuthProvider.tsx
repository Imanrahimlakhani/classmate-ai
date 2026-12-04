"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { getClientAuth } from "@/lib/firebase/client";
import { ensureUser } from "@/lib/api/client";
import { establishSession } from "@/lib/auth/post-auth";
import type { UserProfile } from "@/lib/types";

type PreferredLanguage = "en" | "ur";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  credits: number;
  preferredLanguage: PreferredLanguage;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  setPreferredLanguageLocal: (lang: PreferredLanguage) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function normalizeLanguage(value?: string | null): PreferredLanguage {
  return value === "ur" ? "ur" : "en";
}

function isEmailLike(value: string): boolean {
  return value.includes("@");
}

function fallbackDisplayName(user: User): string {
  const fromAuth = user.displayName?.trim();
  if (fromAuth && !isEmailLike(fromAuth)) return fromAuth;
  const local = user.email?.split("@")[0]?.trim();
  if (local) return local;
  return "Learner";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferredLanguage, setPreferredLanguage] =
    useState<PreferredLanguage>("en");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    const current = getClientAuth().currentUser;
    if (!current) {
      setProfile(null);
      return;
    }
    try {
      setError(null);
      const next = await ensureUser({
        displayName: fallbackDisplayName(current),
        photoURL: current.photoURL,
      });
      setProfile(next);
      setPreferredLanguage(normalizeLanguage(next.preferredLanguage));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not load your profile";
      setError(message);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const authTimeout = window.setTimeout(() => {
      if (!cancelled) setLoading(false);
    }, 8_000);

    const unsubscribe = onAuthStateChanged(getClientAuth(), async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setPreferredLanguage("en");
        setLoading(false);
        return;
      }

      // Unblock gated pages as soon as Firebase auth resolves.
      setLoading(false);

      try {
        setError(null);
        void establishSession(nextUser).catch(() => {
          /* session cookie is best-effort for middleware */
        });
        const next = await ensureUser({
          displayName: fallbackDisplayName(nextUser),
          photoURL: nextUser.photoURL,
        });
        if (cancelled) return;
        setProfile(next);
        setPreferredLanguage(normalizeLanguage(next.preferredLanguage));
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Could not load your profile";
        setError(message);
        setProfile({
          uid: nextUser.uid,
          email: nextUser.email || "",
          displayName: fallbackDisplayName(nextUser),
          photoURL: nextUser.photoURL,
          credits: 0,
          preferredLanguage: "en",
          learningLevel: "intermediate",
          emailVerified: Boolean(nextUser.emailVerified),
          onboardingComplete: false,
          registrationBonusAwarded: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(authTimeout);
      unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      /* ignore */
    }
    await firebaseSignOut(getClientAuth());
    setProfile(null);
    setUser(null);
  }, []);

  const setPreferredLanguageLocal = useCallback((lang: PreferredLanguage) => {
    setPreferredLanguage(lang);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      credits: profile?.credits ?? 0,
      preferredLanguage,
      loading,
      error,
      refreshProfile,
      setPreferredLanguageLocal,
      signOut,
    }),
    [
      user,
      profile,
      preferredLanguage,
      loading,
      error,
      refreshProfile,
      setPreferredLanguageLocal,
      signOut,
    ],
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
