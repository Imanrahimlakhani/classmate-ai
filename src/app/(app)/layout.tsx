"use client";

import { AuthGate } from "@/components/auth/AuthGate";
import { AppShell } from "@/components/app/AppShell";

export default function AppGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate>
      <AppShell>{children}</AppShell>
    </AuthGate>
  );
}
