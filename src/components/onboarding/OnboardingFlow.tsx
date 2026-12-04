"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MicDictateButton } from "@/components/question/MicDictateButton";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import {
  OnboardingShell,
  SelectCard,
} from "@/components/onboarding/OnboardingShell";
import { SearchCombobox } from "@/components/onboarding/SearchCombobox";
import { MissAyeshaMark } from "@/components/brand/MissAyeshaMark";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/components/providers/AuthProvider";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import {
  CONFIDENCE_CYCLE,
  DEGREE_PROGRAMS,
  EXAM_GOALS,
  LEARNING_STYLE_CARDS,
  ONBOARDING_BOARDS,
  ONBOARDING_INTERESTS,
  SEMESTERS,
  STUDY_PATHS,
  UNIVERSITIES,
  confidenceEmoji,
  confidenceLabel,
  gradesForPath,
  mascotReaction,
  subjectsForPath,
  type StudyPathId,
  type SubjectConfidence,
} from "@/lib/learner/onboarding-data";
import {
  emptyLearnerProfile,
  hasCompletedOnboarding,
  preferredLanguageFromLearner,
  type LearnerLanguage,
  type LearnerProfile,
  type LearnerScript,
} from "@/lib/learner/types";
import { inferLearnerStage } from "@/lib/learner/stage";

type StepId =
  | "identity"
  | "studies"
  | "subjects"
  | "styles"
  | "comfort"
  | "meet";

const STEPS: StepId[] = [
  "identity",
  "studies",
  "subjects",
  "styles",
  "comfort",
  "meet",
];

type PlacementQ = {
  id: string;
  prompt: string;
  expectedAnswer: string;
  difficulty: string;
  subject: string;
};

function firstName(value?: string | null): string {
  const t = (value || "").trim();
  if (!t) return "there";
  return t.split(/\s+/)[0] || "there";
}

function cycleConfidence(current?: SubjectConfidence): SubjectConfidence {
  const idx = CONFIDENCE_CYCLE.indexOf(current || "okay");
  return CONFIDENCE_CYCLE[(idx + 1) % CONFIDENCE_CYCLE.length]!;
}

function buildPersonalizedSummary(draft: LearnerProfile): string {
  const name = draft.nickname || draft.name || "friend";
  const style =
    LEARNING_STYLE_CARDS.filter((s) => draft.learningStyles.includes(s.id))
      .map((s) => s.label.toLowerCase())
      .slice(0, 2)
      .join(" and ") || "step by step";
  const lang =
    draft.language === "ur"
      ? draft.script === "roman"
        ? "Roman Urdu"
        : "Urdu"
      : draft.language === "mix"
        ? "a mix of English and Urdu"
        : "English";

  const struggling = Object.entries(draft.subjectConfidence || {})
    .filter(([, c]) => c === "struggling")
    .map(([s]) => s);
  const focus =
    struggling[0] ||
    draft.hardSubjects[0] ||
    draft.likedSubjects[0] ||
    "your subjects";

  let place = "";
  if (draft.stage === "university") {
    const bits = [draft.program, draft.semester, draft.university].filter(Boolean);
    place = bits.length ? ` for ${bits.join(", ")}` : "";
  } else if (draft.stage === "self_learner" && draft.examGoal) {
    place = ` for ${draft.examGoal}`;
  } else if (draft.grade) {
    place = ` in ${draft.grade}`;
  }

  return `Hi ${name}! I'll teach you ${focus}${place}, ${style}, in ${lang}. We'll start gently${struggling[0] ? ` with ${struggling[0]} since that felt tricky` : ""}.`;
}

export function OnboardingFlow({
  initialName,
  reopen = false,
}: {
  initialName?: string;
  reopen?: boolean;
}) {
  const router = useRouter();
  const { refreshProfile, setPreferredLanguageLocal, profile } = useAuth();
  const [stepIndex, setStepIndex] = useState(0);
  const [uiLang, setUiLang] = useState<"en" | "ur">("en");
  const [customSubject, setCustomSubject] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [placementMode, setPlacementMode] = useState(false);
  const [placementQs, setPlacementQs] = useState<PlacementQ[]>([]);
  const [placementIdx, setPlacementIdx] = useState(0);
  const [placementLoading, setPlacementLoading] = useState(false);
  const [answer, setAnswer] = useState("");
  const [placementAnswers, setPlacementAnswers] = useState<
    Array<{
      prompt: string;
      expectedAnswer: string;
      studentAnswer: string;
      difficulty: string;
    }>
  >([]);

  const [draft, setDraft] = useState<LearnerProfile>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem("classmate_onboarding_draft");
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<LearnerProfile> & {
            stepIndex?: number;
          };
          return emptyLearnerProfile({
            name: initialName || "",
            nickname: initialName || "",
            ...parsed,
            ...(reopen && profile?.profile ? profile.profile : {}),
          });
        }
      } catch {
        /* ignore */
      }
    }
    return emptyLearnerProfile({
      name: initialName || "",
      nickname: initialName || "",
      ...(reopen && profile?.profile ? profile.profile : {}),
    });
  });

  useEffect(() => {
    if (reopen) return;
    const done =
      Boolean(profile?.onboardingComplete) ||
      hasCompletedOnboarding(profile?.profile);
    if (!done) return;
    try {
      window.localStorage.removeItem("classmate_onboarding_draft");
    } catch {
      /* ignore */
    }
    router.replace("/app");
  }, [profile, reopen, router]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const done =
      Boolean(profile?.onboardingComplete) ||
      hasCompletedOnboarding(profile?.profile);
    if (done && !reopen) return;
    try {
      const raw = window.localStorage.getItem("classmate_onboarding_draft");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { stepIndex?: number };
      if (typeof parsed.stepIndex === "number") {
        setStepIndex(Math.min(Math.max(0, parsed.stepIndex), STEPS.length - 1));
      }
    } catch {
      /* ignore */
    }
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "classmate_onboarding_draft",
        JSON.stringify({ ...draft, stepIndex }),
      );
    } catch {
      /* ignore */
    }
  }, [draft, stepIndex]);

  const step = STEPS[stepIndex]!;
  const progressCount = 5;
  const progressIndex = Math.min(stepIndex, 4);

  const path = (draft.studyPath || null) as StudyPathId | null;
  const subjectOptions = useMemo(
    () => subjectsForPath(path, draft.program),
    [path, draft.program],
  );

  const voiceField =
    step === "identity" ? "nickname" : placementMode ? "answer" : null;
  const micValue = voiceField === "answer" ? answer : draft.nickname;
  const mic = useSpeechDictation({
    lang: uiLang,
    value: micValue,
    onChange: (v) => {
      if (voiceField === "answer") setAnswer(v);
      else setDraft((d) => ({ ...d, nickname: v, name: v }));
    },
  });

  useEffect(() => {
    if (draft.language === "ur") setUiLang("ur");
    else if (draft.language === "en") setUiLang("en");
  }, [draft.language]);

  const copy = useMemo(
    () =>
      uiLang === "ur"
        ? {
            back: "واپس",
            next: "اگلا",
            skip: "چھوڑیں",
            finish: "سیکھنا شروع کریں →",
            saving: "محفوظ ہو رہا ہے…",
          }
        : {
            back: "Back",
            next: "Next",
            skip: "Skip",
            finish: "Start learning →",
            saving: "Saving your teacher…",
          },
    [uiLang],
  );

  const reaction = mascotReaction({
    step: placementMode ? "comfort" : step,
    nickname: draft.nickname,
    path,
    subjects: draft.hardSubjects,
    styles: draft.learningStyles,
    language: draft.language,
  });

  function patch(partial: Partial<LearnerProfile>) {
    setDraft((d) => ({ ...d, ...partial }));
  }

  function goNext() {
    setError(null);
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    if (placementMode) {
      setPlacementMode(false);
      return;
    }
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  function validateCurrent(): string | null {
    if (step === "identity") {
      if (!draft.nickname.trim()) return "What should we call you?";
      return null;
    }
    if (step === "studies") {
      if (!path) return "Pick where you are in your studies.";
      if (path === "school" || path === "matric" || path === "intermediate") {
        if (!draft.grade) return "Pick your class / year.";
        if (!draft.board) return "Pick your board.";
      }
      if (path === "university") {
        if (!draft.university?.trim()) return "Which university?";
        if (!draft.program?.trim()) return "Which program?";
        if (!draft.semester) return "Which semester?";
      }
      if (path === "self_learner" && !draft.examGoal?.trim()) {
        return "What exam or goal are you preparing for?";
      }
      return null;
    }
    if (step === "subjects") {
      const picked = [
        ...new Set([...draft.hardSubjects, ...draft.likedSubjects]),
      ];
      if (picked.length === 0) return "Pick at least one subject.";
      return null;
    }
    return null;
  }

  function handleNext() {
    const err = validateCurrent();
    if (err) {
      setError(err);
      return;
    }
    goNext();
  }

  function handleSkip() {
    if (step === "identity") {
      if (!draft.nickname.trim()) {
        patch({ nickname: firstName(initialName) || "Learner", name: firstName(initialName) || "Learner" });
      }
      goNext();
      return;
    }
    if (step === "subjects") {
      if (draft.hardSubjects.length === 0 && draft.likedSubjects.length === 0) {
        patch({ hardSubjects: [subjectOptions[0] || "Math"] });
      }
      goNext();
      return;
    }
    if (step === "styles") {
      goNext();
      return;
    }
    if (step === "comfort") {
      void finishWithoutPlacement();
      return;
    }
    goNext();
  }

  function selectPath(id: StudyPathId) {
    const meta = STUDY_PATHS.find((p) => p.id === id)!;
    const grades = gradesForPath(id);
    patch({
      studyPath: id,
      stage: meta.stage,
      grade:
        id === "university"
          ? draft.semester || "Semester 1"
          : id === "self_learner"
            ? draft.examGoal || "Self-learner"
            : grades[0] || draft.grade,
      board:
        id === "university" || id === "self_learner" ? draft.board || "Other" : draft.board || "Federal",
    });
  }

  function toggleSubject(subject: string) {
    setDraft((d) => {
      const confidence = { ...(d.subjectConfidence || {}) };
      const already =
        d.hardSubjects.includes(subject) ||
        d.likedSubjects.includes(subject) ||
        Boolean(confidence[subject]);

      if (!already) {
        confidence[subject] = "okay";
        return {
          ...d,
          hardSubjects: [...d.hardSubjects, subject],
          subjectConfidence: confidence,
        };
      }

      const nextConf = cycleConfidence(confidence[subject]);
      confidence[subject] = nextConf;
      const hard = new Set(d.hardSubjects);
      const liked = new Set(d.likedSubjects);
      hard.delete(subject);
      liked.delete(subject);
      if (nextConf === "struggling") hard.add(subject);
      else if (nextConf === "confident") liked.add(subject);
      else hard.add(subject);
      return {
        ...d,
        hardSubjects: [...hard],
        likedSubjects: [...liked],
        subjectConfidence: confidence,
      };
    });
  }

  function removeSubject(subject: string) {
    setDraft((d) => {
      const confidence = { ...(d.subjectConfidence || {}) };
      delete confidence[subject];
      return {
        ...d,
        hardSubjects: d.hardSubjects.filter((s) => s !== subject),
        likedSubjects: d.likedSubjects.filter((s) => s !== subject),
        subjectConfidence: confidence,
      };
    });
  }

  function addCustomSubject() {
    const s = customSubject.trim();
    if (!s) return;
    setCustomSubject("");
    setDraft((d) => {
      if (
        d.hardSubjects.includes(s) ||
        d.likedSubjects.includes(s) ||
        d.subjectConfidence?.[s]
      ) {
        return d;
      }
      return {
        ...d,
        hardSubjects: [...d.hardSubjects, s],
        subjectConfidence: { ...(d.subjectConfidence || {}), [s]: "okay" },
      };
    });
  }

  function toggleStyle(id: string) {
    setDraft((d) => ({
      ...d,
      learningStyles: d.learningStyles.includes(id)
        ? d.learningStyles.filter((x) => x !== id)
        : [...d.learningStyles, id],
    }));
  }

  function toggleInterest(id: string) {
    setDraft((d) => ({
      ...d,
      interests: d.interests.includes(id)
        ? d.interests.filter((x) => x !== id)
        : [...d.interests, id],
    }));
  }

  async function persist(extra?: Partial<LearnerProfile>) {
    setSaving(true);
    setError(null);
    try {
      const stage = inferLearnerStage({ ...draft, ...extra });
      const payload: LearnerProfile = {
        ...draft,
        ...extra,
        name: (extra?.name ?? draft.name)?.trim() || draft.nickname.trim(),
        nickname: (extra?.nickname ?? draft.nickname).trim(),
        stage,
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      };
      if (payload.stage === "university" && payload.semester) {
        payload.grade = payload.semester;
      }
      if (payload.stage === "self_learner" && payload.examGoal) {
        payload.grade = payload.examGoal;
      }

      await apiFetch("/api/me/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      setPreferredLanguageLocal(preferredLanguageFromLearner(payload));
      await refreshProfile();
      setDraft(payload);
      try {
        window.localStorage.removeItem("classmate_onboarding_draft");
      } catch {
        /* ignore */
      }
      return payload;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save your profile.";
      setError(message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function finishWithoutPlacement() {
    try {
      const struggling = Object.entries(draft.subjectConfidence || {})
        .filter(([, c]) => c === "struggling")
        .map(([s]) => s);
      const levels: Record<string, string> = { ...draft.levels };
      for (const s of [...draft.hardSubjects, ...draft.likedSubjects]) {
        if (!levels[s]) levels[s] = draft.grade || "Getting started";
      }
      await persist({
        levels,
        gaps: struggling.length ? struggling : draft.gaps,
        hardSubjects:
          struggling.length > 0
            ? struggling
            : draft.hardSubjects.length
              ? draft.hardSubjects
              : draft.likedSubjects.slice(0, 1),
      });
      setStepIndex(STEPS.indexOf("meet"));
    } catch {
      /* error already set */
    }
  }

  async function startPlacement() {
    setPlacementLoading(true);
    setError(null);
    try {
      const subject =
        Object.entries(draft.subjectConfidence || {}).find(
          ([, c]) => c === "struggling",
        )?.[0] ||
        draft.hardSubjects[0] ||
        subjectOptions[0] ||
        "Math";
      const res = await apiFetch<{ questions: PlacementQ[] }>("/api/placement", {
        method: "POST",
        body: JSON.stringify({
          action: "generate",
          grade: draft.grade,
          hardSubjects: [subject],
          language: draft.language,
          subject,
        }),
      });
      setPlacementQs(res.questions || []);
      setPlacementIdx(0);
      setPlacementAnswers([]);
      setAnswer("");
      setPlacementMode(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start the quick check.",
      );
    } finally {
      setPlacementLoading(false);
    }
  }

  async function submitPlacementAnswer() {
    const q = placementQs[placementIdx];
    if (!q) return;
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

    if (placementIdx + 1 < placementQs.length) {
      setPlacementIdx((i) => i + 1);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const subject =
        Object.entries(draft.subjectConfidence || {}).find(
          ([, c]) => c === "struggling",
        )?.[0] ||
        draft.hardSubjects[0] ||
        "Math";
      const res = await apiFetch<{
        result: {
          estimatedLevels: Record<string, string>;
          strengths: string[];
          gaps: string[];
          encouragement: string;
        };
        profile: LearnerProfile;
      }>("/api/placement", {
        method: "POST",
        body: JSON.stringify({
          action: "finish",
          grade: draft.grade,
          hardSubjects: draft.hardSubjects,
          language: draft.language,
          subject,
          answers: nextAnswers,
          draftProfile: {
            ...draft,
            onboardingCompleted: true,
          },
        }),
      });
      setPreferredLanguageLocal(preferredLanguageFromLearner(res.profile));
      await refreshProfile();
      setDraft((d) => ({
        ...d,
        ...res.profile,
        levels: res.result.estimatedLevels,
        strengths: res.result.strengths,
        gaps: res.result.gaps,
        onboardingCompleted: true,
      }));
      setPlacementMode(false);
      setStepIndex(STEPS.indexOf("meet"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not finish the check.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStartLearning() {
    if (!draft.onboardingCompleted) {
      try {
        await persist();
      } catch {
        return;
      }
    }
    router.push("/app");
  }

  /* ---------- Screens ---------- */

  if (step === "meet") {
    return (
      <div className="mx-auto w-full max-w-xl px-4 py-10">
        <div className="rounded-[var(--radius-card)] border border-border bg-surface p-6 sm:p-8 shadow-[var(--shadow-card)] text-center space-y-5">
          <MissAyeshaMark size={80} className="mx-auto" />
          <div>
            <h1 className="font-display text-2xl font-semibold">
              Meet your teacher
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-foreground-muted">
              {buildPersonalizedSummary(draft)}
            </p>
          </div>
          <button
            type="button"
            className="text-sm font-medium text-primary hover:text-primary-hover"
            onClick={() => setStepIndex(0)}
          >
            Edit answers
          </button>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          <Button
            type="button"
            className="w-full"
            size="lg"
            loading={saving}
            onClick={() => void handleStartLearning()}
          >
            {saving ? copy.saving : copy.finish}
          </Button>
        </div>
      </div>
    );
  }

  if (placementMode) {
    const q = placementQs[placementIdx];
    return (
      <OnboardingShell
        stepIndex={4}
        stepCount={progressCount}
        title={
          uiLang === "ur" ? "جلدی لیول چیک" : "Quick level check"
        }
        subtitle={`Question ${placementIdx + 1} of ${placementQs.length || 5} · about 2 minutes`}
        reaction="Take your time — guessing is okay!"
        onBack={goBack}
        backLabel={copy.back}
        onSkip={() => void finishWithoutPlacement()}
        skipLabel={uiLang === "ur" ? "چھوڑیں — چلتے چلتے سیکھیں گے" : "Skip — I'll learn as we go"}
        onNext={() => void submitPlacementAnswer()}
        nextLabel={
          placementIdx + 1 >= placementQs.length
            ? copy.finish
            : copy.next
        }
        nextDisabled={!answer.trim()}
        nextLoading={saving}
      >
        {q ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge variant="default">{q.subject}</Badge>
              <Badge variant="default">{q.difficulty}</Badge>
            </div>
            <p className="text-base font-medium leading-relaxed">{q.prompt}</p>
            <div className="flex gap-2">
              <Input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={
                  uiLang === "ur" ? "اپنا جواب لکھیں یا بولیں" : "Type or speak your answer"
                }
              />
              <MicDictateButton
                listening={mic.listening}
                supported={mic.supported}
                onToggle={mic.toggle}
              />
            </div>
          </div>
        ) : (
          <p className="text-sm text-foreground-muted">Loading questions…</p>
        )}
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      stepIndex={progressIndex}
      stepCount={progressCount}
      title={screenTitle(step, draft, uiLang, initialName)}
      subtitle={screenSubtitle(step, uiLang)}
      reaction={reaction}
      onBack={stepIndex > 0 ? goBack : undefined}
      backLabel={copy.back}
      onSkip={step === "studies" ? undefined : handleSkip}
      skipLabel={
        step === "comfort"
          ? uiLang === "ur"
            ? "چھوڑیں — چلتے چلتے سیکھیں گے"
            : "Skip — I'll learn as we go"
          : copy.skip
      }
      hideSkip={step === "studies"}
      onNext={
        step === "comfort"
          ? undefined
          : handleNext
      }
      nextLabel={copy.next}
      nextDisabled={false}
      hideNext={step === "comfort"}
    >
      {step === "identity" ? (
        <IdentityScreen
          draft={draft}
          uiLang={uiLang}
          mic={mic}
          onNickname={(v) => patch({ nickname: v, name: v })}
          onLanguage={(language) => {
            patch({
              language,
              script:
                language === "en"
                  ? "latin"
                  : language === "ur"
                    ? draft.script === "latin"
                      ? "urdu"
                      : draft.script
                    : "roman",
            });
            if (language === "ur") setUiLang("ur");
            if (language === "en") setUiLang("en");
          }}
          onScript={(script) => patch({ script })}
        />
      ) : null}

      {step === "studies" ? (
        <StudiesScreen
          draft={draft}
          uiLang={uiLang}
          path={path}
          onSelectPath={selectPath}
          onPatch={patch}
          onClearError={() => setError(null)}
        />
      ) : null}

      {step === "subjects" ? (
        <SubjectsScreen
          options={subjectOptions}
          draft={draft}
          customSubject={customSubject}
          onCustomChange={setCustomSubject}
          onAddCustom={addCustomSubject}
          onToggle={toggleSubject}
          onRemove={removeSubject}
        />
      ) : null}

      {step === "styles" ? (
        <StylesScreen
          draft={draft}
          uiLang={uiLang}
          onToggleStyle={toggleStyle}
          onToggleInterest={toggleInterest}
        />
      ) : null}

      {step === "comfort" ? (
        <ComfortScreen
          draft={draft}
          uiLang={uiLang}
          loading={placementLoading || saving}
          onToggle={(key, value) =>
            patch({
              accessibility: {
                ...draft.accessibility,
                [key]: value,
                ...(key === "biggerText" ? { largeText: value } : {}),
                ...(key === "readAloud" && value
                  ? {}
                  : {}),
              },
            })
          }
          onStartPlacement={() => void startPlacement()}
          onSkip={() => void finishWithoutPlacement()}
        />
      ) : null}

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </OnboardingShell>
  );
}

function screenTitle(
  step: StepId,
  draft: LearnerProfile,
  uiLang: "en" | "ur",
  initialName?: string,
): string {
  const name = firstName(draft.nickname || initialName);
  if (step === "identity") {
    return uiLang === "ur"
      ? `السلام علیکم ${name}! استاد آپ کو کیا کہے؟`
      : `Hi ${name}! What should your teacher call you?`;
  }
  if (step === "studies") {
    return uiLang === "ur"
      ? "آپ کی پڑھائی کہاں تک ہے؟"
      : "Where are you in your studies?";
  }
  if (step === "subjects") {
    return uiLang === "ur"
      ? "کس چیز میں مدد چاہیے؟"
      : "What do you want help with?";
  }
  if (step === "styles") {
    return uiLang === "ur"
      ? "آپ کیسے بہتر سیکھتے ہیں؟"
      : "How do you learn best?";
  }
  return uiLang === "ur"
    ? "آرام اور رسائی"
    : "Comfort & accessibility";
}

function screenSubtitle(step: StepId, uiLang: "en" | "ur"): string | undefined {
  if (step === "subjects") {
    return uiLang === "ur"
      ? "چپ منتخب کریں، پھر ٹیپ کر کے اعتماد بدلیں 😊😐😟"
      : "Pick subjects, then tap again to mark 😊 confident / 😐 okay / 😟 struggling";
  }
  if (step === "styles") {
    return uiLang === "ur"
      ? "ایک سے زیادہ چن سکتے ہیں — دلچسپیاں اختیاری ہیں"
      : "Multi-select is fine — interests are optional";
  }
  if (step === "comfort") {
    return uiLang === "ur"
      ? "سب اختیاری ہے — پھر ایک چھوٹا لیول چیک یا چھوڑ دیں"
      : "All optional — then a 2-minute level check, or skip";
  }
  return undefined;
}

function IdentityScreen({
  draft,
  uiLang,
  mic,
  onNickname,
  onLanguage,
  onScript,
}: {
  draft: LearnerProfile;
  uiLang: "en" | "ur";
  mic: ReturnType<typeof useSpeechDictation>;
  onNickname: (v: string) => void;
  onLanguage: (v: LearnerLanguage) => void;
  onScript: (v: LearnerScript) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex gap-2">
        <Input
          label={uiLang === "ur" ? "عرفی نام" : "Nickname"}
          value={draft.nickname}
          onChange={(e) => onNickname(e.target.value)}
          autoComplete="nickname"
          placeholder={uiLang === "ur" ? "مثلاً سارا" : "e.g. Sara"}
        />
        <div className="pt-7">
          <MicDictateButton
            listening={mic.listening}
            supported={mic.supported}
            onToggle={mic.toggle}
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground-muted">
          {uiLang === "ur" ? "زبان" : "Language"}
        </legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["en", "English"],
              ["ur", "اردو"],
              ["mix", "Mix (Roman Urdu)"],
            ] as const
          ).map(([code, label]) => (
            <Chip
              key={code}
              selected={draft.language === code}
              onClick={() => onLanguage(code)}
            >
              {label}
            </Chip>
          ))}
        </div>
      </fieldset>

      {draft.language === "ur" || draft.language === "mix" ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground-muted">
            {uiLang === "ur" ? "لپی" : "Script"}
          </legend>
          <div className="flex flex-wrap gap-2">
            <Chip
              selected={draft.script === "urdu"}
              onClick={() => onScript("urdu")}
            >
              اردو script
            </Chip>
            <Chip
              selected={draft.script === "roman"}
              onClick={() => onScript("roman")}
            >
              Roman
            </Chip>
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}

function StudiesScreen({
  draft,
  uiLang,
  path,
  onSelectPath,
  onPatch,
  onClearError,
}: {
  draft: LearnerProfile;
  uiLang: "en" | "ur";
  path: StudyPathId | null;
  onSelectPath: (id: StudyPathId) => void;
  onPatch: (p: Partial<LearnerProfile>) => void;
  onClearError?: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        {STUDY_PATHS.map((p) => (
          <SelectCard
            key={p.id}
            emoji={p.emoji}
            title={uiLang === "ur" ? p.titleUr : p.title}
            blurb={p.blurb}
            selected={path === p.id}
            onClick={() => onSelectPath(p.id)}
          />
        ))}
      </div>

      {path === "school" || path === "matric" || path === "intermediate" ? (
        <div className="space-y-4 rounded-[var(--radius-control)] border border-border bg-background/50 p-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground-muted">
              Class / year
            </legend>
            <div className="flex flex-wrap gap-2">
              {gradesForPath(path).map((g) => (
                <Chip
                  key={g}
                  selected={draft.grade === g}
                  onClick={() => onPatch({ grade: g })}
                >
                  {g}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground-muted">
              Board
            </legend>
            <div className="flex flex-wrap gap-2">
              {ONBOARDING_BOARDS.map((b) => (
                <Chip
                  key={b}
                  selected={draft.board === b}
                  onClick={() => onPatch({ board: b })}
                >
                  {b}
                </Chip>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}

      {path === "university" ? (
        <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-background/50 p-4">
          <SearchCombobox
            label="University"
            value={draft.university || ""}
            options={UNIVERSITIES}
            onChange={(university) => {
              onClearError?.();
              onPatch({ university });
            }}
            placeholder="Search NUST, LUMS, FAST…"
          />
          <SearchCombobox
            label="Degree program"
            value={draft.program || ""}
            options={DEGREE_PROGRAMS}
            onChange={(program) => {
              onClearError?.();
              onPatch({ program });
            }}
            placeholder="BS CS, MBBS, BBA…"
          />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground-muted">
              Semester
            </legend>
            <div className="flex flex-wrap gap-2">
              {SEMESTERS.map((s) => (
                <Chip
                  key={s}
                  selected={draft.semester === s}
                  onClick={() => onPatch({ semester: s, grade: s })}
                >
                  {s.replace("Semester ", "S")}
                </Chip>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}

      {path === "self_learner" ? (
        <div className="space-y-3 rounded-[var(--radius-control)] border border-border bg-background/50 p-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground-muted">
              Exam / goal
            </legend>
            <div className="flex flex-wrap gap-2">
              {EXAM_GOALS.map((g) => (
                <Chip
                  key={g}
                  selected={draft.examGoal === g}
                  onClick={() => onPatch({ examGoal: g, grade: g })}
                >
                  {g}
                </Chip>
              ))}
            </div>
          </fieldset>
          <Input
            label="Target date (optional)"
            type="date"
            value={draft.targetDate || ""}
            onChange={(e) => onPatch({ targetDate: e.target.value || null })}
          />
        </div>
      ) : null}
    </div>
  );
}

function SubjectsScreen({
  options,
  draft,
  customSubject,
  onCustomChange,
  onAddCustom,
  onToggle,
  onRemove,
}: {
  options: string[];
  draft: LearnerProfile;
  customSubject: string;
  onCustomChange: (v: string) => void;
  onAddCustom: () => void;
  onToggle: (s: string) => void;
  onRemove: (s: string) => void;
}) {
  const selected = new Set([
    ...draft.hardSubjects,
    ...draft.likedSubjects,
    ...Object.keys(draft.subjectConfidence || {}),
  ]);
  const extras = [...selected].filter((s) => !options.includes(s));
  const all = [...options, ...extras];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {all.map((s) => {
          const conf = draft.subjectConfidence?.[s];
          const isOn = selected.has(s);
          return (
            <Chip
              key={s}
              selected={isOn}
              onClick={() => onToggle(s)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (isOn) onRemove(s);
              }}
              title={
                isOn
                  ? `Tap to cycle confidence (${confidenceLabel(conf || "okay")}). Right-click to remove.`
                  : "Select subject"
              }
            >
              {isOn ? `${confidenceEmoji(conf || "okay")} ` : null}
              {s}
            </Chip>
          );
        })}
      </div>
      <div className="flex gap-2">
        <Input
          value={customSubject}
          onChange={(e) => onCustomChange(e.target.value)}
          placeholder="Add your own…"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              onAddCustom();
            }
          }}
        />
        <Button type="button" variant="secondary" onClick={onAddCustom}>
          Add
        </Button>
      </div>
      {selected.size > 0 ? (
        <p className="text-xs text-foreground-muted">
          Tip: tap a selected chip to cycle 😐 → 😊 → 😟. Right-click to remove.
        </p>
      ) : null}
    </div>
  );
}

function StylesScreen({
  draft,
  uiLang,
  onToggleStyle,
  onToggleInterest,
}: {
  draft: LearnerProfile;
  uiLang: "en" | "ur";
  onToggleStyle: (id: string) => void;
  onToggleInterest: (id: string) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid gap-2">
        {LEARNING_STYLE_CARDS.map((s) => (
          <SelectCard
            key={s.id}
            emoji={s.emoji}
            title={uiLang === "ur" ? s.labelUr : s.label}
            blurb={s.preview}
            selected={draft.learningStyles.includes(s.id)}
            onClick={() => onToggleStyle(s.id)}
          />
        ))}
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-foreground-muted">
          {uiLang === "ur" ? "چیزیں جو آپ پسند کرتے ہیں (اختیاری)" : "Things you love (optional)"}
        </legend>
        <div className="flex flex-wrap gap-2">
          {ONBOARDING_INTERESTS.map((i) => (
            <Chip
              key={i.id}
              selected={draft.interests.includes(i.id)}
              onClick={() => onToggleInterest(i.id)}
            >
              <span aria-hidden>{i.emoji}</span> {i.label}
            </Chip>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function ComfortScreen({
  draft,
  uiLang,
  loading,
  onToggle,
  onStartPlacement,
  onSkip,
}: {
  draft: LearnerProfile;
  uiLang: "en" | "ur";
  loading: boolean;
  onToggle: (
    key:
      | "readAloud"
      | "biggerText"
      | "simplerWords"
      | "dyslexiaFriendly"
      | "highContrast",
    value: boolean,
  ) => void;
  onStartPlacement: () => void;
  onSkip: () => void;
}) {
  const toggles: Array<{
    key:
      | "readAloud"
      | "biggerText"
      | "simplerWords"
      | "dyslexiaFriendly"
      | "highContrast";
    label: string;
    labelUr: string;
  }> = [
    {
      key: "readAloud",
      label: "Read lessons aloud automatically",
      labelUr: "اسباق خود بخود سنائیں",
    },
    {
      key: "biggerText",
      label: "Larger text",
      labelUr: "بڑا متن",
    },
    {
      key: "simplerWords",
      label: "Simpler words",
      labelUr: "آسان الفاظ",
    },
    {
      key: "dyslexiaFriendly",
      label: "Dyslexia-friendly font",
      labelUr: "ڈسلیکسیا دوستانہ فونٹ",
    },
    {
      key: "highContrast",
      label: "High contrast",
      labelUr: "زیادہ کنٹراسٹ",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        {toggles.map((t) => {
          const on = Boolean(draft.accessibility?.[t.key]);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onToggle(t.key, !on)}
              className={cn(
                "flex w-full items-center justify-between rounded-[var(--radius-control)] border px-4 py-3 text-left text-sm",
                on
                  ? "border-primary bg-primary-soft"
                  : "border-border bg-background/50",
              )}
            >
              <span>{uiLang === "ur" ? t.labelUr : t.label}</span>
              <span
                className={cn(
                  "h-5 w-9 rounded-full p-0.5 transition-colors",
                  on ? "bg-primary" : "bg-border",
                )}
                aria-hidden
              >
                <span
                  className={cn(
                    "block h-4 w-4 rounded-full bg-white transition-transform",
                    on && "translate-x-4",
                  )}
                />
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-[var(--radius-control)] border border-dashed border-border p-4 space-y-3">
        <p className="text-sm font-medium">
          {uiLang === "ur"
            ? "۲ منٹ کا لیول چیک (اختیاری)"
            : "2-minute quick level check (optional)"}
        </p>
        <p className="text-xs text-foreground-muted">
          {uiLang === "ur"
            ? "۵ سوال آپ کے کمزور مضمون میں — یا چھوڑ دیں، چلتے چلتے سیکھیں گے۔"
            : "Five adaptive questions in your weakest subject — or skip and learn as you go."}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="flex-1"
            loading={loading}
            onClick={onStartPlacement}
          >
            {uiLang === "ur" ? "چیک شروع کریں" : "Start quick check"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            loading={loading}
            onClick={onSkip}
          >
            {uiLang === "ur"
              ? "چھوڑیں — چلتے چلتے"
              : "Skip — I'll learn as we go"}
          </Button>
        </div>
      </div>
    </div>
  );
}
