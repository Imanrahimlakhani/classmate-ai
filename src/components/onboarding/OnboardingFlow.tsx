"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import { apiFetch } from "@/lib/api/client";
import { useAuth } from "@/components/providers/AuthProvider";
import {
  BOARDS,
  GRADES,
  INTERESTS,
  LEARNING_STYLES,
  SUBJECTS,
  emptyLearnerProfile,
  preferredLanguageFromLearner,
  type LearnerProfile,
  type LearnerLanguage,
  type LearnerScript,
} from "@/lib/learner/types";

type StepId =
  | "name"
  | "school"
  | "language"
  | "subjects"
  | "styles"
  | "interests"
  | "access"
  | "placement"
  | "result";

const STEPS: StepId[] = [
  "name",
  "school",
  "language",
  "subjects",
  "styles",
  "interests",
  "access",
  "placement",
  "result",
];

type PlacementQ = {
  id: string;
  prompt: string;
  expectedAnswer: string;
  difficulty: string;
  subject: string;
};

export function OnboardingFlow({
  initialName,
  reopen = false,
}: {
  initialName?: string;
  reopen?: boolean;
}) {
  const router = useRouter();
  const { refreshProfile, setPreferredLanguageLocal } = useAuth();
  const [uiLang, setUiLang] = useState<"en" | "ur">("en");
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<LearnerProfile>(() =>
    emptyLearnerProfile({
      name: initialName || "",
      nickname: initialName || "",
    }),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [placementQs, setPlacementQs] = useState<PlacementQ[]>([]);
  const [placementIdx, setPlacementIdx] = useState(0);
  const [placementAnswers, setPlacementAnswers] = useState<
    Array<{
      prompt: string;
      expectedAnswer: string;
      studentAnswer: string;
      difficulty: string;
    }>
  >([]);
  const [answer, setAnswer] = useState("");
  const [resultBlurb, setResultBlurb] = useState<string | null>(null);

  const step = STEPS[stepIndex]!;
  const progressSteps = STEPS.filter((s) => s !== "result");
  const progressIndex = Math.min(stepIndex, progressSteps.length - 1);

  const voiceField =
    step === "name"
      ? "nickname"
      : step === "placement"
        ? "answer"
        : null;

  const micValue = voiceField === "answer" ? answer : draft.nickname;
  const mic = useSpeechDictation({
    lang: uiLang,
    value: micValue,
    onChange: (v) => {
      if (voiceField === "answer") setAnswer(v);
      else setDraft((d) => ({ ...d, nickname: v, name: d.name || v }));
    },
  });

  const copy = useMemo(
    () =>
      uiLang === "ur"
        ? {
            back: "واپس",
            next: "اگلا",
            skip: "چھوڑیں",
            finish: "شروع کریں!",
          }
        : {
            back: "Back",
            next: "Next",
            skip: "Skip",
            finish: "Let's go!",
          },
    [uiLang],
  );

  function toggleChip(list: string[], value: string): string[] {
    return list.includes(value)
      ? list.filter((x) => x !== value)
      : [...list, value];
  }

  async function saveProfile(extra?: Partial<LearnerProfile>) {
    setSaving(true);
    setError(null);
    try {
      const payload = { ...draft, ...extra, onboardingCompleted: true };
      await apiFetch("/api/me/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setPreferredLanguageLocal(preferredLanguageFromLearner(payload));
      await refreshProfile();
      return payload;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function startPlacement() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ questions: PlacementQ[] }>("/api/placement", {
        method: "POST",
        body: JSON.stringify({
          action: "generate",
          grade: draft.grade,
          hardSubjects: draft.hardSubjects.length
            ? draft.hardSubjects
            : ["Math"],
          language: preferredLanguageFromLearner(draft),
        }),
      });
      setPlacementQs(res.questions || []);
      setPlacementIdx(0);
      setPlacementAnswers([]);
      setAnswer("");
      setStepIndex(STEPS.indexOf("placement"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Placement failed to start.");
    } finally {
      setSaving(false);
    }
  }

  async function finishPlacement(skipped: boolean) {
    setSaving(true);
    setError(null);
    try {
      if (skipped || placementAnswers.length === 0) {
        await saveProfile({
          levels: {
            ...(draft.hardSubjects[0]
              ? {
                  [draft.hardSubjects[0]]: draft.grade.replace(
                    "Class",
                    "Grade",
                  ),
                }
              : { Math: draft.grade.replace("Class", "Grade") }),
          },
          strengths: draft.likedSubjects.slice(0, 3),
          gaps: draft.hardSubjects.slice(0, 3).map((s) => `${s}: getting started`),
        });
        setResultBlurb(
          uiLang === "ur"
            ? "تم تیار ہو! آؤ مل کر سیکھتے ہیں۔"
            : "You're all set — let's learn together!",
        );
        setStepIndex(STEPS.indexOf("result"));
        return;
      }

      const res = await apiFetch<{
        result: { encouragement: string; estimatedLevels: Record<string, string>; strengths: string[]; gaps: string[] };
      }>("/api/placement", {
        method: "POST",
        body: JSON.stringify({
          action: "finish",
          grade: draft.grade,
          hardSubjects: draft.hardSubjects,
          language: preferredLanguageFromLearner(draft),
          subject: draft.hardSubjects[0] || "Math",
          answers: placementAnswers,
          draftProfile: draft,
        }),
      });
      setPreferredLanguageLocal(preferredLanguageFromLearner(draft));
      await refreshProfile();
      setResultBlurb(res.result.encouragement);
      setDraft((d) => ({
        ...d,
        levels: res.result.estimatedLevels,
        strengths: res.result.strengths,
        gaps: res.result.gaps,
        onboardingCompleted: true,
      }));
      setStepIndex(STEPS.indexOf("result"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not finish placement.");
    } finally {
      setSaving(false);
    }
  }

  async function goNext() {
    setError(null);
    if (step === "name") {
      if (!draft.nickname.trim()) {
        setError(uiLang === "ur" ? "نام لکھو یا بولو!" : "Tell us what to call you!");
        return;
      }
      setStepIndex((i) => i + 1);
      return;
    }
    if (step === "access") {
      await startPlacement();
      return;
    }
    if (step === "placement") {
      const q = placementQs[placementIdx];
      if (!q) {
        await finishPlacement(true);
        return;
      }
      if (!answer.trim()) {
        setError(uiLang === "ur" ? "جواب دو یا چھوڑ دو۔" : "Answer or skip this one.");
        return;
      }
      const nextAnswers = [
        ...placementAnswers,
        {
          prompt: q.prompt,
          expectedAnswer: q.expectedAnswer,
          studentAnswer: answer.trim(),
          difficulty: q.difficulty,
        },
      ];
      setPlacementAnswers(nextAnswers);
      setAnswer("");
      if (placementIdx >= placementQs.length - 1) {
        // finish with collected answers (include current)
        setPlacementAnswers(nextAnswers);
        setSaving(true);
        try {
          const res = await apiFetch<{
            result: { encouragement: string; estimatedLevels: Record<string, string>; strengths: string[]; gaps: string[] };
          }>("/api/placement", {
            method: "POST",
            body: JSON.stringify({
              action: "finish",
              grade: draft.grade,
              hardSubjects: draft.hardSubjects,
              language: preferredLanguageFromLearner(draft),
              subject: draft.hardSubjects[0] || "Math",
              answers: nextAnswers,
              draftProfile: draft,
            }),
          });
          setPreferredLanguageLocal(preferredLanguageFromLearner(draft));
          await refreshProfile();
          setResultBlurb(res.result.encouragement);
          setStepIndex(STEPS.indexOf("result"));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not finish.");
        } finally {
          setSaving(false);
        }
        return;
      }
      setPlacementIdx((i) => i + 1);
      return;
    }
    if (step === "result") {
      router.replace("/dashboard");
      return;
    }
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    if (step === "placement" && placementIdx > 0) {
      setPlacementIdx((i) => i - 1);
      return;
    }
    setStepIndex((i) => Math.max(0, i - 1));
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-6 sm:py-10" dir={uiLang === "ur" ? "rtl" : "ltr"}>
      <div className="flex items-center justify-between gap-3 mb-6">
        <p className="font-display text-lg font-semibold">
          {reopen
            ? uiLang === "ur"
              ? "پروفائل اپڈیٹ"
              : "Update my profile"
            : uiLang === "ur"
              ? "آؤ جان پہچان کریں!"
              : "Let's get to know you!"}
        </p>
        <button
          type="button"
          className="rounded-full border border-border px-3 py-1 text-sm"
          onClick={() => setUiLang((l) => (l === "en" ? "ur" : "en"))}
        >
          {uiLang === "en" ? "اردو" : "EN"}
        </button>
      </div>

      <div className="flex justify-center gap-1.5 mb-6" aria-label="Progress">
        {progressSteps.map((s, i) => (
          <span
            key={s}
            className={cn(
              "h-2.5 w-2.5 rounded-full",
              i <= progressIndex ? "bg-sky-500" : "bg-slate-200",
            )}
          />
        ))}
      </div>

      <div className="rounded-3xl border border-border bg-surface p-5 sm:p-6 shadow-[var(--shadow-soft)] min-h-[360px] flex flex-col">
        {step === "name" ? (
          <StepShell
            emoji="👋"
            title={uiLang === "ur" ? "تمہارا نام کیا ہے؟" : "What should your teacher call you?"}
            subtitle={uiLang === "ur" ? "عرفی نام بالکل ٹھیک ہے!" : "A nickname is perfect!"}
          >
            <div className="relative">
              <Input
                value={
                  mic.listening && mic.interim && mic.livePreview
                    ? mic.livePreview
                    : draft.nickname
                }
                onChange={(e) => {
                  if (mic.listening) mic.stop();
                  const v = e.target.value;
                  setDraft((d) => ({
                    ...d,
                    nickname: v,
                    name: d.name || v,
                  }));
                }}
                placeholder={uiLang === "ur" ? "مثلاً علی، زارا…" : "e.g. Ali, Zara…"}
                className="pr-12 text-lg"
                aria-label="Nickname"
              />
              <div className="absolute right-2 top-2">
                <MicDictateButton
                  listening={mic.listening}
                  supported={mic.supported}
                  onToggle={mic.toggle}
                />
              </div>
            </div>
            <Input
              className="mt-3"
              value={draft.name}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              placeholder={uiLang === "ur" ? "پورا نام (اختیاری)" : "Full name (optional)"}
            />
          </StepShell>
        ) : null}

        {step === "school" ? (
          <StepShell
            emoji="🏫"
            title={uiLang === "ur" ? "کلاس اور بورڈ؟" : "Class & board?"}
            subtitle={uiLang === "ur" ? "عمر بھی بتا دو اگر چاہو" : "Age is optional"}
          >
            <label className="text-sm text-foreground-muted">Age</label>
            <Input
              type="number"
              min={5}
              max={20}
              value={draft.age ?? ""}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  age: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="mb-3"
            />
            <p className="text-sm font-medium mb-2">Grade</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
              {GRADES.map((g) => (
                <ChoiceCard
                  key={g}
                  selected={draft.grade === g}
                  onClick={() => setDraft((d) => ({ ...d, grade: g }))}
                  label={g}
                />
              ))}
            </div>
            <p className="text-sm font-medium mt-4 mb-2">Board</p>
            <div className="grid grid-cols-2 gap-2">
              {BOARDS.map((b) => (
                <ChoiceCard
                  key={b}
                  selected={draft.board === b}
                  onClick={() => setDraft((d) => ({ ...d, board: b }))}
                  label={b}
                />
              ))}
            </div>
          </StepShell>
        ) : null}

        {step === "language" ? (
          <StepShell
            emoji="🗣️"
            title={uiLang === "ur" ? "کس زبان میں سیکھو گے؟" : "How should we talk?"}
          >
            {(
              [
                ["en", "English", "Aa"],
                ["ur", "Urdu", "ا"],
                ["mix", "Mix / Roman Urdu", "Aا"],
              ] as const
            ).map(([id, label, emoji]) => (
              <ChoiceCard
                key={id}
                selected={draft.language === id}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    language: id as LearnerLanguage,
                    script:
                      id === "en"
                        ? "latin"
                        : id === "ur"
                          ? "urdu"
                          : d.script === "latin"
                            ? "roman"
                            : d.script,
                  }))
                }
                label={label}
                emoji={emoji}
                className="mb-2"
              />
            ))}
            {draft.language !== "en" ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <ChoiceCard
                  selected={draft.script === "urdu"}
                  onClick={() => setDraft((d) => ({ ...d, script: "urdu" as LearnerScript }))}
                  label="Urdu script"
                  emoji="اُردو"
                />
                <ChoiceCard
                  selected={draft.script === "roman"}
                  onClick={() => setDraft((d) => ({ ...d, script: "roman" as LearnerScript }))}
                  label="Roman Urdu"
                  emoji="Abc"
                />
              </div>
            ) : null}
          </StepShell>
        ) : null}

        {step === "subjects" ? (
          <StepShell
            emoji="📚"
            title={uiLang === "ur" ? "کون سے مضامین؟" : "Subjects you like & find hard"}
            subtitle={uiLang === "ur" ? "کئی چُن سکتے ہو" : "Tap as many as you want"}
          >
            <p className="text-sm font-medium mb-2">Hard for me 😅</p>
            <ChipRow
              options={[...SUBJECTS]}
              selected={draft.hardSubjects}
              onToggle={(v) =>
                setDraft((d) => ({
                  ...d,
                  hardSubjects: toggleChip(d.hardSubjects, v),
                }))
              }
            />
            <p className="text-sm font-medium mt-4 mb-2">I like these ❤️</p>
            <ChipRow
              options={[...SUBJECTS]}
              selected={draft.likedSubjects}
              onToggle={(v) =>
                setDraft((d) => ({
                  ...d,
                  likedSubjects: toggleChip(d.likedSubjects, v),
                }))
              }
            />
          </StepShell>
        ) : null}

        {step === "styles" ? (
          <StepShell
            emoji="🧠"
            title={uiLang === "ur" ? "تم کیسے سیکھتے ہو؟" : "How do you learn best?"}
          >
            <div className="grid gap-2">
              {LEARNING_STYLES.map((s) => (
                <ChoiceCard
                  key={s.id}
                  selected={draft.learningStyles.includes(s.id)}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      learningStyles: toggleChip(d.learningStyles, s.id),
                    }))
                  }
                  label={s.label}
                  emoji={s.emoji}
                />
              ))}
            </div>
          </StepShell>
        ) : null}

        {step === "interests" ? (
          <StepShell
            emoji="✨"
            title={uiLang === "ur" ? "تمہیں کیا پسند ہے؟" : "What are you into?"}
            subtitle={uiLang === "ur" ? "مثالوں کے لیے استعمال ہوگا" : "We'll use these in examples"}
          >
            <div className="grid grid-cols-2 gap-2">
              {INTERESTS.map((i) => (
                <ChoiceCard
                  key={i.id}
                  selected={draft.interests.includes(i.id)}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      interests: toggleChip(d.interests, i.id),
                    }))
                  }
                  label={i.label}
                  emoji={i.emoji}
                />
              ))}
            </div>
          </StepShell>
        ) : null}

        {step === "access" ? (
          <StepShell
            emoji="♿"
            title={uiLang === "ur" ? "اضافی مدد؟" : "Any extra help?"}
            subtitle={uiLang === "ur" ? "سب اختیاری ہے" : "All optional — parent contact too"}
          >
            {(
              [
                ["readAloud", "Read aloud by default", "🔊"],
                ["biggerText", "Bigger text", "🔍"],
                ["simplerWords", "Simpler words / reading support", "🧩"],
              ] as const
            ).map(([key, label, emoji]) => (
              <ChoiceCard
                key={key}
                selected={Boolean(draft.accessibility[key])}
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    accessibility: {
                      ...d.accessibility,
                      [key]: !d.accessibility[key],
                    },
                  }))
                }
                label={label}
                emoji={emoji}
                className="mb-2"
              />
            ))}
            <Input
              className="mt-3"
              type="email"
              value={draft.parentEmail || ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, parentEmail: e.target.value }))
              }
              placeholder="Parent email (optional)"
            />
            <Input
              className="mt-2"
              value={draft.parentPhone || ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, parentPhone: e.target.value }))
              }
              placeholder="Parent phone (optional)"
            />
          </StepShell>
        ) : null}

        {step === "placement" ? (
          <StepShell
            emoji="🎯"
            title={uiLang === "ur" ? "چھوٹا سا چیک" : "Quick placement check"}
            subtitle={
              placementQs.length
                ? `${placementIdx + 1}/${placementQs.length} · skip anytime`
                : "Loading questions…"
            }
          >
            {placementQs[placementIdx] ? (
              <>
                <Badge variant="neutral" className="mb-3">
                  {placementQs[placementIdx]!.difficulty}
                </Badge>
                <p className="text-base sm:text-lg font-medium mb-4 leading-snug">
                  {placementQs[placementIdx]!.prompt}
                </p>
                <div className="relative">
                  <Input
                    value={
                      mic.listening && mic.interim && mic.livePreview
                        ? mic.livePreview
                        : answer
                    }
                    onChange={(e) => {
                      if (mic.listening) mic.stop();
                      setAnswer(e.target.value);
                    }}
                    placeholder="Your answer"
                    className="pr-12"
                  />
                  <div className="absolute right-2 top-2">
                    <MicDictateButton
                      listening={mic.listening}
                      supported={mic.supported}
                      onToggle={mic.toggle}
                    />
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-foreground-muted">Getting questions ready…</p>
            )}
          </StepShell>
        ) : null}

        {step === "result" ? (
          <StepShell
            emoji="🌟"
            title={uiLang === "ur" ? "تم زبردست ہو!" : "You're amazing!"}
            subtitle={resultBlurb || "Your teacher is ready."}
          >
            <div className="rounded-2xl bg-sky-50 border border-sky-100 p-4 text-sm space-y-2">
              {Object.entries(draft.levels || {}).map(([k, v]) => (
                <p key={k}>
                  <strong>{k}:</strong> {v}
                </p>
              ))}
              {draft.gaps?.[0] ? (
                <p className="text-foreground-muted">
                  Next focus: {draft.gaps[0]}
                </p>
              ) : null}
            </div>
          </StepShell>
        ) : null}

        {error ? (
          <p className="text-sm text-red-600 mt-3" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-auto pt-6 flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={goBack}
            disabled={stepIndex === 0 || saving}
          >
            {copy.back}
          </Button>
          <div className="flex gap-2">
            {step === "placement" || step === "access" ? (
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => void finishPlacement(true)}
              >
                {copy.skip}
              </Button>
            ) : null}
            <Button
              type="button"
              loading={saving}
              onClick={() => void goNext()}
            >
              {step === "result" ? copy.finish : copy.next}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepShell({
  emoji,
  title,
  subtitle,
  children,
}: {
  emoji: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-4xl mb-3" aria-hidden>
        {emoji}
      </div>
      <h1 className="font-display text-2xl font-semibold text-balance">{title}</h1>
      {subtitle ? (
        <p className="text-sm text-foreground-muted mt-1 mb-4">{subtitle}</p>
      ) : (
        <div className="mb-4" />
      )}
      {children}
    </div>
  );
}

function ChoiceCard({
  selected,
  onClick,
  label,
  emoji,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
  emoji?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "w-full rounded-2xl border px-3 py-3 text-left text-sm font-medium transition-colors",
        selected
          ? "border-sky-400 bg-sky-50 text-sky-900"
          : "border-border bg-background hover:border-sky-300",
        className,
      )}
    >
      {emoji ? <span className="mr-2">{emoji}</span> : null}
      {label}
    </button>
  );
}

function ChipRow({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const on = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onToggle(opt)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm",
              on
                ? "border-sky-400 bg-sky-50 text-sky-900"
                : "border-border bg-background",
            )}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}
