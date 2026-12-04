"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Camera, CheckCircle2, Sparkles, Languages } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { TeacherMark } from "@/components/brand/TeacherMark";
import { Button } from "@/components/ui/Button";

const fade = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

export default function LandingPage() {
  const reduce = useReducedMotion();

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="relative z-10 border-b border-border bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 py-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Account">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Start free</Button>
            </Link>
          </nav>
        </div>
      </header>

      <section className="brand-atmosphere relative overflow-hidden border-b border-border">
        <div className="relative z-10 mx-auto grid max-w-[1200px] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-24">
          <motion.div
            // Only hide→show when we know reduced-motion is false; never leave opacity:0.
            initial={reduce === false ? "hidden" : false}
            animate="show"
            variants={fade}
            transition={{ duration: 0.4 }}
          >
            <p className="font-display text-sm font-semibold tracking-wide text-primary uppercase mb-3">
              ClassMate AI
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-foreground">
              The AI teacher that explains until you understand — in English or{" "}
              <span className="font-urdu" dir="rtl">
                اردو
              </span>
            </h1>
            <p className="mt-5 text-lg text-foreground-muted max-w-xl">
              Snap homework or ask anything. ClassMate AI plans, verifies, and
              guides you — from Class 1 to university.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup">
                <Button size="lg">Start free</Button>
              </Link>
              <a href="#how">
                <Button size="lg" variant="secondary">
                  See how it works
                </Button>
              </a>
            </div>
          </motion.div>

          <motion.div
            initial={reduce === false ? { opacity: 0, y: 24 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="relative"
          >
            <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TeacherMark size={36} />
                  <div>
                    <p className="text-sm font-semibold">Limits · Calculus</p>
                    <p className="text-xs text-foreground-muted">Semester 1</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-chip)] bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                </span>
              </div>
              <div className="mt-4 rounded-[var(--radius-control)] bg-primary-soft/50 px-3 py-3 text-sm">
                <p className="font-medium">ClassMate AI</p>
                <p className="mt-1 text-foreground-muted">
                  Before we jump to the answer — what do you think happens as x
                  gets closer to 2?
                </p>
              </div>
              <div className="mt-3 rounded-[var(--radius-control)] border border-border px-3 py-2 text-sm text-foreground-muted">
                Your turn… (Guide mode)
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <h2 className="font-display text-3xl font-semibold text-center">
          How it works
        </h2>
        <p className="mt-2 text-center text-foreground-muted">
          Snap → Agent plans & verifies → Learn step by step
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: <Camera className="h-5 w-5" />,
              title: "Snap or ask",
              body: "Type, paste a screenshot, or photograph homework — even a full worksheet.",
            },
            {
              icon: <Sparkles className="h-5 w-5" />,
              title: "Agent plans & verifies",
              body: "Understanding → planning → solving → verifying before you see the explanation.",
            },
            {
              icon: <Languages className="h-5 w-5" />,
              title: "Learn your way",
              body: "Guide me, Explain, or Visual — English or Urdu, with accessibility baked in.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[var(--radius-card)] border border-border bg-surface p-5"
            >
              <div className="text-primary">{item.icon}</div>
              <h3 className="mt-3 font-semibold">{item.title}</h3>
              <p className="mt-2 text-sm text-foreground-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-surface/60">
        <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 grid gap-8 lg:grid-cols-2 lg:items-center">
          <div>
            <h2 className="font-display text-3xl font-semibold">
              Why it&apos;s different
            </h2>
            <ul className="mt-6 space-y-3 text-sm text-foreground-muted">
              <li>✓ Verified answers — not a confident guess</li>
              <li>✓ Adapts from Class 1 to university semester depth</li>
              <li>✓ Guides instead of dumping the final answer</li>
              <li>✓ Urdu + voice + accessibility options</li>
            </ul>
          </div>
          <div className="rounded-[var(--radius-card)] border border-border bg-background aspect-video flex items-center justify-center text-foreground-muted text-sm">
            Visual lesson preview · 16:9 player
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <h2 className="font-display text-3xl font-semibold text-center">
          Built for Pakistan
        </h2>
        <p className="mt-3 text-center text-foreground-muted max-w-2xl mx-auto">
          Federal, Punjab, Sindh, Cambridge boards · MDCAT / ECAT / NTS prep ·
          Urdu script & Roman · NUST to Class 5.
        </p>
      </section>

      <section className="mx-auto max-w-[800px] px-4 pb-16 sm:px-6">
        <h2 className="font-display text-2xl font-semibold text-center mb-8">
          FAQ
        </h2>
        <div className="space-y-4">
          {[
            [
              "Is it free?",
              "Yes to start — written Guide/Explain are free. Visual lessons use demo credits.",
            ],
            [
              "Does it work in Urdu?",
              "Yes — English, اردو script, or Roman Urdu mix, with math kept LTR.",
            ],
            [
              "Will it just give answers?",
              "Guide mode asks you first. Explain mode still shows verified steps.",
            ],
          ].map(([q, a]) => (
            <details
              key={q}
              className="rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3"
            >
              <summary className="cursor-pointer font-medium">{q}</summary>
              <p className="mt-2 text-sm text-foreground-muted">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/signup">
            <Button size="lg">Start free</Button>
          </Link>
        </div>
      </section>

      <footer className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        ClassMate AI · Agents of Change · DevFest Pakistan
      </footer>
    </div>
  );
}
