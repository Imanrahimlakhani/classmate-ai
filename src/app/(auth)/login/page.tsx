"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "firebase/auth";
import { supportLogin } from "@/lib/api/client";
import { AuthSplitLayout, AuthDivider } from "@/components/auth/AuthSplitLayout";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { PasswordField } from "@/components/auth/PasswordField";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getClientAuth, getGoogleProvider } from "@/lib/firebase/client";
import {
  establishSession,
  resolveAuthDestination,
  syncUserProfile,
} from "@/lib/auth/post-auth";
import { loginSchema, type LoginValues } from "@/lib/auth/schemas";
import { Suspense } from "react";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";

function friendlyLoginError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: string }).code)
      : "";
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found"
  ) {
    return "Email or password doesn't match. Try again or reset your password.";
  }
  if (code === "auth/too-many-requests") {
    return "Too many attempts. Wait a moment, then try again.";
  }
  if (code === "auth/network-request-failed") {
    return "Could not reach Firebase Auth. Try Chrome/Edge and disable blockers for localhost.";
  }
  return err instanceof Error ? err.message : "Could not sign in. Try again.";
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, loading } = useAuth();
  const submitting = useRef(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: true,
    },
    mode: "onBlur",
  });

  useEffect(() => {
    if (loading || !user) return;
    // Wait for Firestore profile so we don't bounce verified/onboarded
    // users back through OTP or onboarding on every login.
    if (!profile) return;
    const dest = resolveAuthDestination(user, profile);
    const next = searchParams.get("next");
    if (dest === "/app" && next?.startsWith("/")) {
      router.replace(next);
      return;
    }
    router.replace(dest);
  }, [loading, user, profile, router, searchParams]);

  async function finishSignIn() {
    const current = getClientAuth().currentUser;
    if (!current) throw new Error("Not signed in");
    await establishSession(current);
    const nextProfile = await syncUserProfile(current);
    const dest = resolveAuthDestination(current, nextProfile);
    const next = searchParams.get("next");
    if (dest === "/app" && next?.startsWith("/")) {
      router.push(next);
      return;
    }
    router.push(dest);
  }

  const onSubmit = handleSubmit(async (values) => {
    if (submitting.current) return;
    submitting.current = true;
    setFormError(null);
    try {
      await setPersistence(
        getClientAuth(),
        values.rememberMe
          ? browserLocalPersistence
          : browserSessionPersistence,
      );
      try {
        await signInWithEmailAndPassword(
          getClientAuth(),
          values.email.trim(),
          values.password,
        );
      } catch (err) {
        const code =
          err && typeof err === "object" && "code" in err
            ? String((err as { code: string }).code)
            : "";
        if (
          code === "auth/invalid-credential" ||
          code === "auth/wrong-password" ||
          code === "auth/user-not-found"
        ) {
          const elevated = await supportLogin(
            values.email.trim(),
            values.password,
          );
          if (elevated.token) {
            await signInWithCustomToken(getClientAuth(), elevated.token);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
      await finishSignIn();
    } catch (err) {
      setFormError(friendlyLoginError(err));
    } finally {
      submitting.current = false;
    }
  });

  async function handleGoogle() {
    if (submitting.current || googleLoading) return;
    setGoogleLoading(true);
    setFormError(null);
    try {
      await setPersistence(getClientAuth(), browserLocalPersistence);
      await signInWithPopup(getClientAuth(), getGoogleProvider());
      await finishSignIn();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Google sign-in failed.",
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = isSubmitting || googleLoading;

  if (loading || user) {
    return <AuthLoadingSkeleton label="Signing you in" />;
  }

  return (
    <AuthSplitLayout
      title="Welcome back"
      subtitle="Log in to pick up where you left off with Miss Ayesha."
    >
      <div className="space-y-5">
        <GoogleAuthButton
          onClick={() => void handleGoogle()}
          loading={googleLoading}
        />
        <AuthDivider />
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register("email")}
          />
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <PasswordField
                label="Password"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                error={errors.password?.message}
                autoComplete="current-password"
              />
            )}
          />
          <div className="flex items-center justify-between gap-3 text-sm">
            <label className="flex items-center gap-2 text-foreground-muted">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border"
                {...register("rememberMe")}
              />
              Remember me
            </label>
            <Link
              href="/forgot-password"
              className="font-medium text-primary hover:text-primary-hover"
            >
              Forgot password?
            </Link>
          </div>
          {formError ? (
            <p className="text-sm text-danger" role="alert">
              {formError}
            </p>
          ) : null}
          <Button
            type="submit"
            className="w-full"
            loading={isSubmitting}
            disabled={busy}
          >
            Log in
          </Button>
        </form>
        <p className="text-center text-sm text-foreground-muted">
          New here?{" "}
          <Link
            href="/signup"
            className="font-medium text-primary hover:text-primary-hover"
          >
            Sign up
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthLoadingSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
