import Link from "next/link";
import {
  Camera,
  FileUp,
  Keyboard,
  BookOpen,
  Video,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";

function HeroIllustration() {
  return (
    <div
      className="absolute inset-0 overflow-hidden pointer-events-none"
      aria-hidden
    >
      <div className="absolute inset-0 bg-gradient-to-b from-primary-soft/80 via-background to-background" />
      <svg
        className="absolute left-1/2 top-8 w-[min(1100px,95vw)] -translate-x-1/2 opacity-90"
        viewBox="0 0 1100 520"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="80"
          y="60"
          width="940"
          height="400"
          rx="28"
          fill="white"
          stroke="#E2E8F0"
          strokeWidth="2"
        />
        <rect x="120" y="100" width="520" height="8" rx="4" fill="#CBD5E1" />
        <rect x="120" y="130" width="420" height="8" rx="4" fill="#E2E8F0" />
        <rect x="120" y="160" width="360" height="8" rx="4" fill="#E2E8F0" />
        <rect
          x="120"
          y="210"
          width="280"
          height="120"
          rx="12"
          fill="#EFF6FF"
          stroke="#BFDBFE"
        />
        <text
          x="160"
          y="255"
          fill="#2563EB"
          fontFamily="Georgia, serif"
          fontSize="22"
        >
          ∫ f(x) dx = F(x) + C
        </text>
        <rect x="120" y="360" width="200" height="8" rx="4" fill="#E2E8F0" />
        <rect x="120" y="390" width="160" height="8" rx="4" fill="#E2E8F0" />
        <circle cx="820" cy="200" r="72" fill="#2563EB" opacity="0.12" />
        <circle cx="820" cy="200" r="48" fill="#2563EB" />
        <rect x="792" y="188" width="16" height="24" rx="8" fill="white" />
        <rect x="832" y="188" width="16" height="24" rx="8" fill="white" />
        <path
          d="M798 228q22 18 44 0"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <rect x="680" y="300" width="280" height="120" rx="16" fill="#F8FAFC" stroke="#E2E8F0" />
        <rect x="710" y="330" width="90" height="6" rx="3" fill="#94A3B8" />
        <rect x="710" y="350" width="120" height="6" rx="3" fill="#CBD5E1" />
        <rect x="710" y="370" width="80" height="6" rx="3" fill="#CBD5E1" />
        <path
          d="M60 460 Q 550 380 1040 460"
          stroke="#2563EB"
          strokeOpacity="0.15"
          strokeWidth="3"
          fill="none"
        />
      </svg>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <header className="relative z-10 border-b border-border bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Account">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Sign up</Button>
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-border">
        <HeroIllustration />
        <div className="relative z-10 mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28 text-center">
          <p className="font-display text-sm font-medium tracking-wide text-primary uppercase mb-4">
            ClassMate AI
          </p>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-semibold tracking-tight text-foreground max-w-3xl mx-auto">
            Understand tough topics with a teacher who never rushes you.
          </h1>
          <p className="mt-5 text-lg text-foreground-muted max-w-2xl mx-auto">
            Type a question, snap a photo, or upload homework — get clear steps
            in writing or a guided video explanation.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/register">
              <Button size="lg">Sign up free</Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="secondary">
                Log in
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" id="how-it-works">
        <h2 className="font-display text-3xl font-semibold text-center mb-10">
          How it works
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Keyboard,
              title: "Type your question",
              body: "Describe what you are stuck on in plain language.",
            },
            {
              icon: Camera,
              title: "Use your camera",
              body: "Capture a textbook page or whiteboard in seconds.",
            },
            {
              icon: FileUp,
              title: "Upload an image",
              body: "Drop a photo of notes, worksheets, or problem sets.",
            },
          ].map((item) => (
            <Card key={item.title} className="text-center">
              <CardContent className="pt-8 pb-8">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <item.icon className="h-6 w-6" aria-hidden />
                </div>
                <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm text-foreground-muted">{item.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="font-display text-3xl font-semibold text-center mb-10">
            Written or video — your pace
          </h2>
          <div className="grid gap-8 md:grid-cols-2">
            <Card>
              <CardContent className="pt-8">
                <div className="flex items-center gap-3 mb-4">
                  <BookOpen className="h-6 w-6 text-primary" aria-hidden />
                  <h3 className="font-display text-xl font-semibold">
                    Written explanation
                  </h3>
                </div>
                <p className="text-foreground-muted text-sm leading-relaxed">
                  Step-by-step breakdowns with formulas, verification notes, and
                  room to ask follow-ups. Included free with every question.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-8">
                <div className="flex items-center gap-3 mb-4">
                  <Video className="h-6 w-6 text-primary" aria-hidden />
                  <h3 className="font-display text-xl font-semibold">
                    Video lesson
                  </h3>
                </div>
                <p className="text-foreground-muted text-sm leading-relaxed">
                  A narrated walkthrough like a patient tutor at the board. Uses
                  credits so you choose when video is worth it.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="font-display text-3xl font-semibold text-center mb-10">
          Built for real study sessions
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 max-w-3xl mx-auto">
          {[
            "Math-friendly rendering with clear formulas",
            "English and Urdu explanations",
            "Follow-up questions on the same lesson",
            "Your recent lessons, always one click away",
          ].map((text) => (
            <li
              key={text}
              className="flex items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-foreground-muted"
            >
              <Sparkles className="h-5 w-5 shrink-0 text-primary mt-0.5" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 py-8 sm:px-6 text-sm text-foreground-muted">
          <Logo href="/" size="sm" />
          <p>© {new Date().getFullYear()} ClassMate AI. Learn calmly, deeply.</p>
          <div className="flex gap-4">
            <Link href="/login" className="hover:text-foreground">
              Log in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Sign up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}