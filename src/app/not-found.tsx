import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4 px-4 text-center bg-background">
      <Logo href="/" />
      <h1 className="font-display text-3xl font-semibold">Page not found</h1>
      <p className="text-sm text-foreground-muted max-w-md">
        That link wandered off. Let&apos;s get you back to learning.
      </p>
      <Link href="/app">
        <Button>Go to Home</Button>
      </Link>
    </div>
  );
}
