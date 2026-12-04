"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createUserWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { toast } from "sonner";
import { AuthSplitLayout, AuthDivider } from "@/components/auth/AuthSplitLayout";
import { AuthLoadingSkeleton } from "@/components/auth/AuthLoadingSkeleton";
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
import { signupSchema, type SignupValues } from "@/lib/auth/schemas";
import { config } from "@/lib/config";
import { ensureUser } from "@/lib/api/client";

function friendlyAuthError(err: unknown): {
  message: string;
  emailInUse?: boolean;
} {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: string }).code)
      : "";
  if (code === "auth/email-already-in-use") {
    return {
      message: "That email is already registered.",
      emailInUse: true,
    };
  }
  if (code === "auth/weak-password") {
    return { message: "Pick a stronger password (8+ chars, a letter, a number)." };
  }
  if (code === "auth/invalid-email") {
    return { message: "That email doesn't look right." };
  }
  if (code === "auth/network-request-failed") {
    return {
      message:
        "Could not reach Firebase Auth. Try Chrome/Edge, disable blockers for localhost, then retry.",
    };
  }
  return {
    message:
      err instanceof Error ? err.message : "Could not create your account.",
  };
}

export default function SignupPage() {
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const submitting = useRef(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [emailInUse, setEmailInUse] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
    mode: "onBlur",
  });

  useEffect(() => {
    if (loading || !user || !profile) return;
    router.replace(resolveAuthDestination(user, profile));
  }, [loading, user, profile, router]);

  async function persistProfile(name: string) {
    const user = getClientAuth().currentUser;
    if (!user) throw new Error("Not signed in");
    await establishSession(user);
    const profile = await ensureUser({
      name,
      displayName: name,
      photoURL: user.photoURL,
    });
    if (!profile?.uid) {
      throw new Error("Profile did not save. Please retry.");
    }
    return profile;
  }

  const onSubmit = handleSubmit(async (values) => {
    if (submitting.current) return;
    submitting.current = true;
    setFormError(null);
    setEmailInUse(false);
    try {
      const cred = await createUserWithEmailAndPassword(
        getClientAuth(),
        values.email.trim(),
        values.password,
      );
      await updateProfile(cred.user, { displayName: values.name.trim() });
      try {
        const profile = await persistProfile(values.name.trim());
        router.push(resolveAuthDestination(cred.user, profile));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Account created, but profile save failed.",
          {
            action: {
              label: "Retry",
              onClick: () => {
                void (async () => {
                  try {
                    const profile = await persistProfile(values.name.trim());
                    router.push(
                      resolveAuthDestination(
                        getClientAuth().currentUser!,
                        profile,
                      ),
                    );
                  } catch (retryErr) {
                    toast.error(
                      retryErr instanceof Error
                        ? retryErr.message
                        : "Still couldn't save. Try again.",
                    );
                  }
                })();
              },
            },
          },
        );
      }
    } catch (err) {
      const mapped = friendlyAuthError(err);
      setFormError(mapped.message);
      setEmailInUse(Boolean(mapped.emailInUse));
    } finally {
      submitting.current = false;
    }
  });

  async function handleGoogle() {
    if (submitting.current || googleLoading) return;
    setGoogleLoading(true);
    setFormError(null);
    try {
      const cred = await signInWithPopup(
        getClientAuth(),
        getGoogleProvider(),
      );
      await establishSession(cred.user);
      const profile = await syncUserProfile(cred.user);
      router.push(resolveAuthDestination(cred.user, profile));
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Google sign-up failed.",
      );
    } finally {
      setGoogleLoading(false);
    }
  }

  const busy = isSubmitting || googleLoading;

  if (loading || user) {
    return <AuthLoadingSkeleton label="Setting up your account" />;
  }

  return (
    <AuthSplitLayout
      title="Create your account"
      subtitle={`Start with ${config.credits.registrationBonus} free credits — Miss Ayesha is ready when you are.`}
    >
      <div className="space-y-5">
        <GoogleAuthButton
          onClick={() => void handleGoogle()}
          loading={googleLoading}
          label="Continue with Google"
        />
        <AuthDivider />
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Full name"
            autoComplete="name"
            error={errors.name?.message}
            {...register("name")}
          />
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
                showStrength
                autoComplete="new-password"
              />
            )}
          />
          <p className="-mt-2 text-xs text-foreground-muted">
            8+ characters, include a letter and a number.
          </p>
          <Controller
            name="confirmPassword"
            control={control}
            render={({ field }) => (
              <PasswordField
                label="Confirm password"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                error={errors.confirmPassword?.message}
                autoComplete="new-password"
              />
            )}
          />
          <label className="flex items-start gap-2.5 text-sm text-foreground-muted">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 rounded border-border"
              {...register("acceptTerms")}
            />
            <span>
              I agree to the{" "}
              <span className="font-medium text-foreground">Terms</span> and{" "}
              <span className="font-medium text-foreground">Privacy Policy</span>
              .
              {errors.acceptTerms?.message ? (
                <span className="mt-1 block text-danger" role="alert">
                  {errors.acceptTerms.message}
                </span>
              ) : null}
            </span>
          </label>

          {formError ? (
            <p className="text-sm text-danger" role="alert">
              {formError}{" "}
              {emailInUse ? (
                <Link
                  href="/login"
                  className="font-medium text-primary hover:text-primary-hover"
                >
                  Log in instead?
                </Link>
              ) : null}
            </p>
          ) : null}

          <Button type="submit" className="w-full" loading={isSubmitting} disabled={busy}>
            Create account
          </Button>
        </form>
        <p className="text-center text-sm text-foreground-muted">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:text-primary-hover"
          >
            Log in
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
