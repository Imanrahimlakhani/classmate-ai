"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { sendPasswordResetEmail } from "firebase/auth";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getClientAuth } from "@/lib/firebase/client";
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from "@/lib/auth/schemas";
import { maskEmail } from "@/lib/auth/otp-client";

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const email = values.email.trim();
      await sendPasswordResetEmail(getClientAuth(), email);
      setSentTo(email);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: string }).code)
          : "";
      if (code === "auth/user-not-found") {
        // Avoid account enumeration — still show success-style confirmation.
        setSentTo(values.email.trim());
        return;
      }
      setFormError(
        err instanceof Error ? err.message : "Could not send reset email.",
      );
    }
  });

  return (
    <AuthSplitLayout
      title="Reset your password"
      subtitle="We'll email you a secure link to choose a new one."
    >
      {sentTo ? (
        <div className="space-y-5 rounded-[var(--radius-card)] border border-border bg-surface p-5">
          <p className="text-sm text-foreground" role="status">
            Check your inbox — we sent reset instructions to{" "}
            <span className="font-medium">{maskEmail(sentTo)}</span>.
          </p>
          <p className="text-sm text-foreground-muted">
            Don&apos;t see it? Check spam, or wait a minute and try again.
          </p>
          <Link href="/login">
            <Button type="button" className="w-full">
              Back to log in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register("email")}
          />
          {formError ? (
            <p className="text-sm text-danger" role="alert">
              {formError}
            </p>
          ) : null}
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Send reset link
          </Button>
          <p className="text-center text-sm text-foreground-muted">
            <Link
              href="/login"
              className="font-medium text-primary hover:text-primary-hover"
            >
              Back to log in
            </Link>
          </p>
        </form>
      )}
    </AuthSplitLayout>
  );
}
