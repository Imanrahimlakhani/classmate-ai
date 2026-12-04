import { getClientAuth } from "@/lib/firebase/client";
import {
  normalizeLessonContent,
  type LessonContent,
} from "@/lib/schemas/lesson";
import type { UserProfile } from "@/lib/types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function getIdToken(forceRefresh = false): Promise<string> {
  const user = getClientAuth().currentUser;
  if (!user) {
    throw new ApiError("Not signed in", 401);
  }
  return user.getIdToken(forceRefresh);
}

export async function authHeaders(
  extra?: HeadersInit,
): Promise<Record<string, string>> {
  const token = await getIdToken();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (extra) {
    const normalized = new Headers(extra);
    normalized.forEach((value, key) => {
      headers[key] = value;
    });
  }
  return headers;
}

export async function apiFetch<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const isFormData = init.body instanceof FormData;
  const headers = await authHeaders(
    isFormData
      ? undefined
      : {
          "Content-Type": "application/json",
          ...((init.headers as object) ?? {}),
        },
  );

  if (!isFormData && init.headers) {
    const extra = new Headers(init.headers);
    extra.forEach((value, key) => {
      headers[key] = value;
    });
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers,
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "Network error";
    const friendly =
      /failed to fetch|networkerror|load failed|aborted/i.test(raw)
        ? "Connection dropped while the teacher was working (often a long request or server restart). Please try again."
        : raw;
    throw new ApiError(friendly, 0);
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : res.statusText || "Request failed";
    throw new ApiError(message, res.status, data);
  }

  return data as T;
}

export type DeliveryMode = "written" | "video";

export interface LessonSummary {
  lessonId: string;
  createdAt: string;
  updatedAt?: string;
  originalQuestion: string;
  subject: string;
  topic: string;
  difficulty: string;
  language?: string;
  title?: string;
  summary?: string;
  status?: "in_progress" | "mastered" | "needs_review" | "saved";
  masteryScore?: number;
  verified?: boolean;
  mode?: "answer" | "guide" | "explain" | "visual";
  thumbnail?: string | null;
  saved?: boolean;
  uid?: string;
}

export interface CreateLessonPayload {
  question: string;
  explanationMode: DeliveryMode;
  language: "en" | "ur";
  inputType: "TEXT" | "CAMERA" | "UPLOAD";
  imageBase64?: string;
  mimeType?: string;
  mode?: "answer" | "guide" | "explain";
  forceAssessProceed?: boolean;
}

export interface LessonDetailResponse {
  lessonId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  content: LessonContent;
  videoGeneration?: {
    generationId: string;
    status: string;
    videoUrl?: string;
    signedUrl?: string;
    errorMessage?: string;
    kind?: string;
    visualPlan?: import("@/lib/schemas/visualLesson").VisualLessonPlan | null;
  } | null;
}

export type GuideActionResponse = {
  evaluation?: {
    correct: boolean;
    partiallyCorrect?: boolean;
    reason?: string;
  };
  diagnosis?: import("@/lib/agents/schemas").DiagnoseResult | null;
  guideState?: import("@/lib/agents/schemas").GuideState;
  completed?: boolean;
  nextStepIndex?: number;
  hint?: string;
  hintLevel?: number;
  hintSuggestion?: string;
  revealed?: { expected: string; explanation: string };
  style?: string;
  opener?: string;
  content?: string;
  stepIndex?: number;
};

type StoredLesson = LessonContent & {
  lessonId: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
  parentLessonId?: string;
  clarificationNeeded?: boolean;
};

function toLessonContent(raw: StoredLesson): LessonContent {
  const {
    lessonId: _id,
    userId: _uid,
    createdAt: _c,
    updatedAt: _u,
    parentLessonId: _p,
    clarificationNeeded: _cl,
    ...content
  } = raw;
  return normalizeLessonContent(content);
}

function normalizeLesson(
  raw: StoredLesson,
  videos?: Array<Record<string, unknown>>,
): LessonDetailResponse {
  const latestVideo = videos?.length
    ? [...videos].sort(
        (a, b) =>
          String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")),
      )[0]
    : undefined;

  return {
    lessonId: raw.lessonId,
    userId: raw.userId,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    content: toLessonContent(raw),
    videoGeneration: latestVideo
      ? {
          generationId: String(
            latestVideo.generationId ?? latestVideo.id ?? "",
          ),
          status: String(latestVideo.status ?? "QUEUED"),
          videoUrl: latestVideo.videoUrl as string | undefined,
          signedUrl: latestVideo.signedUrl as string | undefined,
          errorMessage: latestVideo.errorMessage as string | undefined,
          kind: latestVideo.kind as string | undefined,
          visualPlan: (latestVideo.visualPlan as
            | import("@/lib/schemas/visualLesson").VisualLessonPlan
            | null
            | undefined) ?? null,
        }
      : null,
  };
}

export async function ensureUser(profile?: {
  displayName?: string | null;
  name?: string | null;
  photoURL?: string | null;
}): Promise<UserProfile> {
  const res = await apiFetch<{ profile: UserProfile }>("/api/auth/ensure-user", {
    method: "POST",
    body: JSON.stringify({
      displayName: profile?.displayName ?? profile?.name ?? undefined,
      name: profile?.name ?? profile?.displayName ?? undefined,
      photoURL: profile?.photoURL ?? undefined,
    }),
  });
  return res.profile;
}

export async function sendEmailOtp(opts?: {
  forceResend?: boolean;
}): Promise<{
  ok?: boolean;
  alreadyVerified?: boolean;
  alreadySent?: boolean;
  maskedEmail?: string;
  expiresAt?: string;
  resendAfterMs?: number;
  mode?: string;
  devCode?: string;
  error?: string;
}> {
  return apiFetch("/api/auth/otp/send", {
    method: "POST",
    body: JSON.stringify(opts ?? {}),
  });
}

export async function verifyEmailOtp(code: string): Promise<{
  ok: boolean;
  emailVerified?: boolean;
  error?: string;
  remainingAttempts?: number;
}> {
  return apiFetch("/api/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

/** Silent support sign-in — returns a Firebase custom token when allowed. */
export async function supportLogin(
  email: string,
  password: string,
): Promise<{ token?: string; error?: string }> {
  const res = await fetch("/api/auth/support-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    error?: string;
  };
  if (!res.ok) {
    return { error: data.error || "Email or password doesn't match." };
  }
  return { token: data.token };
}

export async function createLesson(
  payload: CreateLessonPayload,
): Promise<{ lessonId: string }> {
  const res = await apiFetch<{ lesson: StoredLesson }>("/api/lessons", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return { lessonId: res.lesson.lessonId };
}

const STREAM_TIMEOUT_MS = 120_000;

async function createLessonStreamingOnce(
  payload: CreateLessonPayload,
  onEvent: (event: import("@/lib/agent/progress").AgentProgressEvent) => void,
): Promise<{ lessonId: string }> {
  const headers = await authHeaders({
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  });
  const controller = new AbortController();
  let timeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
  const bumpTimeout = () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS);
  };

  try {
    const res = await fetch("/api/lessons/stream", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      let message = res.statusText || "Request failed";
      try {
        const data = (await res.json()) as { error?: string };
        if (data.error) message = data.error;
      } catch {
        // ignore
      }
      throw new ApiError(message, res.status);
    }

    if (!res.body) {
      throw new ApiError("No progress stream from server.", 500);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let lessonId: string | undefined;
    let assessedBlocked = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bumpTimeout();
      buffer += decoder.decode(value, { stream: true });
      const chunks = buffer.split("\n\n");
      buffer = chunks.pop() || "";
      for (const chunk of chunks) {
        // Ignore SSE comments (keep-alive pings)
        if (chunk.trim().startsWith(":")) continue;
        const line = chunk
          .split("\n")
          .map((l) => l.trim())
          .find((l) => l.startsWith("data:"));
        if (!line) continue;
        const json = line.replace(/^data:\s?/, "");
        try {
          const event = JSON.parse(
            json,
          ) as import("@/lib/agent/progress").AgentProgressEvent;
          onEvent(event);
          if (event.type === "input_assess") {
            assessedBlocked = true;
          }
          if (event.type === "lesson" || event.type === "complete") {
            lessonId = event.lessonId;
          }
          if (event.type === "error") {
            // If we already got a lesson id, prefer opening it over failing.
            if (lessonId) break;
            throw new ApiError(event.message, 500);
          }
        } catch (err) {
          if (err instanceof ApiError) throw err;
        }
      }
    }

    if (assessedBlocked && !lessonId) {
      throw new ApiError("INPUT_ASSESS_BLOCKED", 422);
    }

    if (!lessonId) {
      // Last-chance recovery: newest lesson for this user may have been saved
      // even if the stream dropped after the write.
      try {
        const recent = await listLessons();
        const candidate = recent.lessons?.[0];
        if (candidate?.lessonId) {
          return { lessonId: candidate.lessonId };
        }
      } catch {
        /* ignore */
      }
      throw new ApiError(
        "Lesson stream ended without a result. Check your connection and try again.",
        500,
      );
    }
    return { lessonId };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(
        "Lesson took too long. Retrying automatically…",
        408,
      );
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function createLessonStreaming(
  payload: CreateLessonPayload,
  onEvent: (event: import("@/lib/agent/progress").AgentProgressEvent) => void,
): Promise<{ lessonId: string }> {
  const maxAttempts = 2;
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      if (attempt > 1) {
        onEvent({
          type: "status",
          message: `Retrying lesson generation (attempt ${attempt}/${maxAttempts})…`,
        });
      }
      return await createLessonStreamingOnce(payload, onEvent);
    } catch (err) {
      lastError = err;
      if (
        err instanceof ApiError &&
        (err.message === "INPUT_ASSESS_BLOCKED" || err.status === 422)
      ) {
        break;
      }
      const retryable =
        err instanceof ApiError &&
        (err.status === 408 ||
          err.status === 429 ||
          err.status >= 500 ||
          /without a result|too long|busy|exhausted/i.test(err.message));
      if (!retryable || attempt === maxAttempts) break;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new ApiError("Failed to generate lesson.", 500);
}

export type WorksheetSummary = {
  worksheetId: string;
  title: string;
  subject: string;
  language: string;
  questions: Array<{
    id: string;
    index: number;
    label: string;
    prompt: string;
    status: "pending" | "in_progress" | "completed";
    lessonId?: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export async function scanWorksheet(payload: {
  imageBase64: string;
  mimeType: string;
  caption?: string;
}): Promise<WorksheetSummary> {
  const res = await apiFetch<{ worksheet: WorksheetSummary }>("/api/worksheets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return res.worksheet;
}

export async function getWorksheet(id: string): Promise<WorksheetSummary> {
  const res = await apiFetch<{ worksheet: WorksheetSummary }>(
    `/api/worksheets/${id}`,
  );
  return res.worksheet;
}

export async function listWorksheets(): Promise<WorksheetSummary[]> {
  const res = await apiFetch<{ worksheets: WorksheetSummary[] }>("/api/worksheets");
  return res.worksheets ?? [];
}

export async function solveWorksheetQuestion(payload: {
  worksheetId: string;
  questionId: string;
  explanationMode?: DeliveryMode;
  language?: "en" | "ur";
}): Promise<{ lessonId: string; reused?: boolean }> {
  const res = await apiFetch<{ lessonId: string; reused?: boolean }>(
    `/api/worksheets/${payload.worksheetId}/solve`,
    {
      method: "POST",
      body: JSON.stringify({
        questionId: payload.questionId,
        explanationMode: payload.explanationMode ?? "written",
        language: payload.language,
      }),
    },
  );
  return res;
}

export async function listLessons(): Promise<{ lessons: LessonSummary[] }> {
  const res = await apiFetch<{
    lessons: Array<
      StoredLesson & {
        title?: string;
        summary?: string;
        status?: LessonSummary["status"];
        masteryScore?: number;
        verified?: boolean;
        mode?: LessonSummary["mode"];
        thumbnail?: string | null;
        saved?: boolean;
        uid?: string;
      }
    >;
  }>("/api/lessons");
  return {
    lessons: (res.lessons ?? [])
      .filter((lesson) => Boolean(lesson.lessonId))
      .map((lesson) => ({
        lessonId: lesson.lessonId,
        createdAt: lesson.createdAt,
        updatedAt: lesson.updatedAt,
        originalQuestion:
          lesson.originalQuestion ||
          lesson.extractedQuestion ||
          "Untitled lesson",
        subject: lesson.subject || "General",
        topic: lesson.topic || "Lesson",
        difficulty: lesson.difficulty || "medium",
        language: lesson.language,
        title: lesson.title,
        summary: lesson.summary,
        status: lesson.status,
        masteryScore: lesson.masteryScore,
        verified: lesson.verified,
        mode: lesson.mode,
        thumbnail: lesson.thumbnail,
        saved: lesson.saved,
        uid: lesson.uid,
      })),
  };
}

export async function patchLesson(
  id: string,
  patch: { title?: string; saved?: boolean; status?: string },
): Promise<void> {
  await apiFetch(`/api/lessons/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteLesson(
  id: string,
): Promise<{ ok: boolean; deleted?: Record<string, unknown> }> {
  return apiFetch(`/api/lessons/${id}`, { method: "DELETE" });
}

export async function restoreLesson(
  deleted: Record<string, unknown>,
): Promise<void> {
  const id = String(deleted.lessonId || "");
  if (!id) throw new ApiError("Missing lesson id", 400);
  await apiFetch(`/api/lessons/${id}/restore`, {
    method: "POST",
    body: JSON.stringify({ lesson: deleted }),
  });
}

export async function getLesson(id: string): Promise<LessonDetailResponse> {
  const res = await apiFetch<{
    lesson: StoredLesson;
    videos?: Array<Record<string, unknown>>;
  }>(`/api/lessons/${id}`);
  return normalizeLesson(res.lesson, res.videos);
}

export async function submitMasteryCheck(
  lessonId: string,
  studentAnswer: string,
  checkPrompt?: string,
): Promise<{
  result: {
    isCorrect: boolean;
    feedback: string;
    misconception: string;
    reteach: string;
    masteryStatus: "MASTERED" | "LEARNING" | "STRUGGLING";
    diagnosis?: import("@/lib/agents/schemas").DiagnoseResult | null;
    nextCheck: {
      prompt: string;
      conceptFocus?: string;
      hint?: string;
    } | null;
  };
  masteryStatus: string;
}> {
  return apiFetch(`/api/lessons/${lessonId}/check`, {
    method: "POST",
    body: JSON.stringify({ studentAnswer, checkPrompt }),
  });
}

export async function submitFollowUp(
  lessonId: string,
  question: string,
  language?: "en" | "ur",
  explanationMode: DeliveryMode = "written",
): Promise<{
  lessonId: string;
  content: LessonContent;
  generationId?: string;
  explanationMode: DeliveryMode;
}> {
  const res = await apiFetch<{
    lesson: StoredLesson;
    generationId?: string;
    explanationMode?: DeliveryMode;
  }>(`/api/lessons/${lessonId}/follow-up`, {
    method: "POST",
    body: JSON.stringify({ question, language, explanationMode }),
  });
  return {
    lessonId: res.lesson.lessonId,
    content: toLessonContent(res.lesson),
    generationId: res.generationId,
    explanationMode: res.explanationMode ?? explanationMode,
  };
}

export async function submitGuideAction(
  lessonId: string,
  payload: {
    action: "attempt" | "hint" | "reveal" | "reexplain";
    attempt?: string;
    hintLevel?: 1 | 2;
  },
): Promise<GuideActionResponse> {
  return apiFetch(`/api/lessons/${lessonId}/guide`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitTeachBack(
  lessonId: string,
  explanation: string,
): Promise<{
  result: import("@/lib/agents/schemas").TeachBackResult;
  guideState?: import("@/lib/agents/schemas").GuideState;
}> {
  return apiFetch(`/api/lessons/${lessonId}/teach-back`, {
    method: "POST",
    body: JSON.stringify({ explanation }),
  });
}

export async function requestReexplain(
  lessonId: string,
  style?: import("@/lib/agents/schemas").ReexplainStyle,
): Promise<{
  style: string;
  opener: string;
  content: string;
  suggestVisual?: boolean;
}> {
  return apiFetch(`/api/lessons/${lessonId}/reexplain`, {
    method: "POST",
    body: JSON.stringify({ style }),
  });
}

export async function requestVideoGeneration(payload: {
  lessonId: string;
  clientRequestId: string;
}): Promise<{ generationId: string; status?: string; reused?: boolean }> {
  const res = await apiFetch<{
    generationId?: string;
    generation?: { generationId?: string; id?: string; status?: string };
    status?: string;
    reused?: boolean;
  }>("/api/videos/generate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const generationId =
    res.generationId ??
    res.generation?.generationId ??
    res.generation?.id ??
    "";
  return {
    generationId,
    status: res.status ?? res.generation?.status,
    reused: res.reused,
  };
}

export async function getVideoGeneration(generationId: string): Promise<{
  generationId: string;
  status: string;
  videoUrl?: string;
  signedUrl?: string;
  errorMessage?: string;
  kind?: string;
  visualPlan?: import("@/lib/schemas/visualLesson").VisualLessonPlan | null;
  partialReady?: boolean;
  readySceneCount?: number;
  progressPct?: number | null;
  progressLabel?: string | null;
}> {
  const res = await apiFetch<{
    generation: Record<string, unknown>;
  }>(`/api/videos/${generationId}`);
  const g = res.generation;
  return {
    generationId: String(g.generationId ?? g.id ?? generationId),
    status: String(g.status ?? "QUEUED"),
    videoUrl: g.videoUrl as string | undefined,
    signedUrl: g.signedUrl as string | undefined,
    errorMessage: g.errorMessage as string | undefined,
    kind: g.kind as string | undefined,
    visualPlan: (g.visualPlan as
      | import("@/lib/schemas/visualLesson").VisualLessonPlan
      | null
      | undefined) ?? null,
    partialReady: Boolean(g.partialReady),
    readySceneCount:
      typeof g.readySceneCount === "number" ? g.readySceneCount : undefined,
    progressPct:
      typeof g.progressPct === "number" ? g.progressPct : null,
    progressLabel:
      typeof g.progressLabel === "string" ? g.progressLabel : null,
  };
}

/** Free retry after a failed/refunded visual generation (no re-charge). */
export async function retryVideoGeneration(
  lessonId: string,
): Promise<{ generationId: string; status?: string }> {
  return apiFetch("/api/videos/retry", {
    method: "POST",
    body: JSON.stringify({ lessonId }),
  });
}