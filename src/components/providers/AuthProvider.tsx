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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferredLanguage, setPreferredLanguage] =
    useState<PreferredLanguage>("en");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshProfile = useCallback(async () => {
    if (!getClientAuth().currentUser) {
      setProfile(null);
      return;
    }
    try {
      setError(null);
      const next = await ensureUser();
      setProfile(next);
      setPreferredLanguage(normalizeLanguage(next.preferredLanguage));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not load your profile";
      setError(message);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getClientAuth(), async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setPreferredLanguage("en");
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        setError(null);
        const next = await ensureUser();
        setProfile(next);
        setPreferredLanguage(normalizeLanguage(next.preferredLanguage));
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not load your profile";
        setError(message);
        setProfile(null);
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const signOut = useCallback(async () => {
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