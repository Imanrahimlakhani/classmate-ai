/**
 * Single entry point for all Gemini calls.
 * Supports Vertex AI (ADC) or Gemini Developer API (GEMINI_API_KEY).
 */
import { GoogleGenAI } from "@google/genai";
import { config } from "@/lib/config";

/**
 * Probe / fallback order.
 * gdp-event-tcbkeb only serves gemini-3.5-flash @ global — keep dead models
 * out of the hot path so a 429 doesn't cascade into minutes of 404 noise.
 */
/** Developer API + Vertex-friendly model ids (first working wins). */
export const FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-flash-latest",
  "gemini-3.5-flash-lite",
  "gemini-2.0-flash",
] as const;

export type GenerateContentParams = {
  model?: string;
  contents: unknown;
  config?: Record<string, unknown>;
};

export type ModelFailureLog = {
  model: string;
  location: string;
  project: string;
  status?: number | string;
  message: string;
  raw?: string;
};

type GeminiGlobals = typeof globalThis & {
  __classmateAiClient?: GoogleGenAI;
  __classmateAiClientKey?: string;
  __classmateWorkingModel?: string;
  __classmateActiveApiKey?: string;
};

function listApiKeys(): string[] {
  return [
    process.env.GEMINI_API_KEY?.trim(),
    process.env.GEMINI_API_KEY_FALLBACK?.trim(),
  ].filter((k): k is string => Boolean(k));
}

function activeApiKey(): string | undefined {
  const g = globalThis as GeminiGlobals;
  if (g.__classmateActiveApiKey) return g.__classmateActiveApiKey;
  return listApiKeys()[0];
}

function promoteApiKey(key: string) {
  const g = globalThis as GeminiGlobals;
  g.__classmateActiveApiKey = key;
  delete g.__classmateAiClient;
  delete g.__classmateAiClientKey;
}

function resolveModelId(preferred?: string): string {
  const g = globalThis as GeminiGlobals;
  const raw = (
    preferred ||
    g.__classmateWorkingModel ||
    process.env.GEMINI_MODEL ||
    process.env.MODEL_ID ||
    config.gemini.model ||
    "gemini-3.5-flash"
  ).trim();
  return raw;
}

function resolveFastModelId(): string {
  const g = globalThis as GeminiGlobals;
  const raw = (
    process.env.GEMINI_FAST_MODEL ||
    g.__classmateWorkingModel ||
    process.env.MODEL_ID ||
    config.gemini.fastModel ||
    resolveModelId()
  ).trim();
  return raw;
}

export function resolveLocation(): string {
  // gdp-event-tcbkeb only serves gemini-3.5-flash on location=global.
  return (
    process.env.GOOGLE_CLOUD_LOCATION ||
    config.gcp.location ||
    "global"
  ).trim();
}

export function resolveProject(): string {
  return config.gcp.projectId;
}

function clientCacheKey(location = resolveLocation()): string {
  const apiKey = activeApiKey();
  if (apiKey) return `api:${apiKey.slice(0, 12)}`;
  return `vertex:${resolveProject()}:${location}`;
}

export function getAiClient(location = resolveLocation()): GoogleGenAI {
  const g = globalThis as GeminiGlobals;
  const key = clientCacheKey(location);
  if (g.__classmateAiClient && g.__classmateAiClientKey === key) {
    return g.__classmateAiClient;
  }

  const apiKey = activeApiKey();
  const client = apiKey
    ? new GoogleGenAI({ apiKey })
    : new GoogleGenAI({
        vertexai: true,
        project: resolveProject(),
        location,
      });

  g.__classmateAiClient = client;
  g.__classmateAiClientKey = key;
  return client;
}

/** Force client rebuild (after env / health discovery). */
export function resetAiClient(): void {
  const g = globalThis as GeminiGlobals;
  delete g.__classmateAiClient;
  delete g.__classmateAiClientKey;
  delete g.__classmateActiveApiKey;
}

function isApiKeyFailure(err: unknown): boolean {
  const { status, message } = extractModelError(err);
  return (
    Number(status) === 400 ||
    Number(status) === 401 ||
    Number(status) === 403 ||
    Number(status) === 429 ||
    /api.?key|invalid.?key|permission|quota|billing|exhausted/i.test(message)
  );
}

export function setWorkingModel(model: string): void {
  const g = globalThis as GeminiGlobals;
  g.__classmateWorkingModel = model;
}

/** @deprecated use getAiClient */
export function getGenAI(): GoogleGenAI {
  return getAiClient();
}

export function getStrongModel(): string {
  return resolveModelId();
}

export function getFastModel(): string {
  return resolveFastModelId();
}

export function getGeminiModelName(): string {
  return getStrongModel();
}

export function modelFallbackChain(preferred?: string): string[] {
  const primary = resolveModelId(preferred);
  const chain = [primary, ...FALLBACK_MODELS.filter((m) => m !== primary)];
  return [...new Set(chain)];
}

export function extractModelError(err: unknown): {
  status?: number | string;
  message: string;
  raw: string;
} {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : JSON.stringify(err);
  let status: number | string | undefined;
  let message = raw;

  // Google GenAI often embeds JSON in the message
  const jsonMatch = raw.match(/\{[\s\S]*"error"[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        error?: { code?: number; status?: string; message?: string };
      };
      status = parsed.error?.code ?? parsed.error?.status;
      message = parsed.error?.message || raw;
    } catch {
      /* keep raw */
    }
  }
  if (status === undefined) {
    const codeMatch = raw.match(/\b(404|403|429|500|503)\b/);
    if (codeMatch) status = Number(codeMatch[1]);
  }
  return { status, message, raw };
}

export function logModelFailure(
  model: string,
  err: unknown,
  location = resolveLocation(),
): ModelFailureLog {
  const extracted = extractModelError(err);
  const entry: ModelFailureLog = {
    model,
    location,
    project: resolveProject(),
    status: extracted.status,
    message: extracted.message,
    raw: extracted.raw.slice(0, 800),
  };
  console.error(
    `[ai] FAIL model=${entry.model} location=${entry.location} project=${entry.project} status=${entry.status ?? "?"} message=${entry.message}`,
  );
  if (entry.raw && entry.raw !== entry.message) {
    console.error(`[ai] FAIL raw=${entry.raw}`);
  }
  return entry;
}

function isRetryableModelError(err: unknown): boolean {
  const { status, message } = extractModelError(err);
  const lower = message.toLowerCase();
  const code = Number(status);
  return (
    code === 404 ||
    code === 429 ||
    code === 500 ||
    code === 503 ||
    lower.includes("not found") ||
    lower.includes("404") ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("unavailable") ||
    lower.includes("deadline") ||
    lower.includes("publisher model")
  );
}

function isVertexPermissionDenied(status: unknown, message: string): boolean {
  // Only real Vertex/IAM 403s — never timeouts, network blips, or auth UX copy.
  if (Number(status) !== 403) return false;
  if (/timeout|deadline|aborted|ETIMEDOUT|ECONNRESET|fetch failed/i.test(message)) {
    return false;
  }
  return /PERMISSION_DENIED|permission.?denied|caller does not have permission|ACCESS_TOKEN_SCOPE|aiplatform\.googleapis|Vertex AI API has not been used|requires billing to be enabled|billing/i.test(
    message,
  );
}

export function friendlyAiError(err: unknown): string {
  const { status, message } = extractModelError(err);
  if (/timeout|deadline|aborted|ETIMEDOUT|took too long/i.test(message)) {
    return "That took too long. Tap Retry — your question is saved.";
  }
  if (
    Number(status) === 404 ||
    /not found|publisher model/i.test(message)
  ) {
    return "The AI model is temporarily unavailable. Tap Retry in a moment.";
  }
  if (Number(status) === 429 || /resource_exhausted|quota/i.test(message)) {
    return "We're a bit busy right now. Wait a few seconds and Retry.";
  }
  if (Number(status) === 403 && /billing|enable billing/i.test(message)) {
    return "Google Cloud billing is off for this project, so Vertex AI can't run. Open billing or set GEMINI_API_KEY, then Retry.";
  }
  if (isVertexPermissionDenied(status, message)) {
    return "AI access isn't configured for this project. Ask your admin to enable Vertex AI.";
  }
  if (message.trim().startsWith("{") || message.includes('"error"')) {
    return "Something went wrong on our side. Tap Retry.";
  }
  return message.length > 160
    ? `${message.slice(0, 157)}…`
    : message || "Something went wrong. Tap Retry.";
}

/**
 * generateContent with automatic model fallback on 404/429/5xx.
 */
function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function isRateLimitError(err: unknown): boolean {
  const { status, message } = extractModelError(err);
  return (
    Number(status) === 429 ||
    /resource_exhausted|quota|rate.?limit/i.test(message)
  );
}

export async function generateWithFallback(
  params: GenerateContentParams,
): Promise<Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>> {
  const location = resolveLocation();
  const keys = listApiKeys();
  const keyPasses = keys.length ? keys : [undefined];
  const chain = modelFallbackChain(params.model);
  let lastError: unknown;

  for (let k = 0; k < keyPasses.length; k++) {
    const key = keyPasses[k];
    if (key) promoteApiKey(key);
    const ai = getAiClient(location);
    const keyLabel = key ? `api:${key.slice(0, 10)}…` : "vertex";

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i]!;
      const attempts = 3;
      for (let attempt = 0; attempt < attempts; attempt++) {
        try {
          const result = await ai.models.generateContent({
            model,
            contents: params.contents as never,
            config: params.config as never,
          });
          if (i > 0 || attempt > 0 || k > 0) {
            console.info(
              `[ai] OK model=${model} auth=${keyLabel} attempt=${attempt + 1}`,
            );
          }
          setWorkingModel(model);
          return result;
        } catch (err) {
          lastError = err;
          logModelFailure(model, err, location);
          if (isRateLimitError(err) && attempt < attempts - 1) {
            const wait = 1500 * (attempt + 1);
            console.warn(
              `[ai] 429 model=${model} auth=${keyLabel} — retry in ${wait}ms`,
            );
            await sleep(wait);
            continue;
          }
          break;
        }
      }

      if (isRetryableModelError(lastError) && i < chain.length - 1) {
        console.warn(`[ai] → trying next model ${chain[i + 1]}`);
        continue;
      }
      break;
    }

    // Exhausted models on this key — try fallback API key once.
    if (
      key &&
      k < keyPasses.length - 1 &&
      isApiKeyFailure(lastError)
    ) {
      console.warn(`[ai] → switching to fallback GEMINI_API_KEY`);
      continue;
    }
    break;
  }

  throw new Error(friendlyAiError(lastError));
}

export type HealthProbeResult = {
  model: string;
  location: string;
  ok: boolean;
  ms: number;
  status?: number | string;
  message?: string;
  sample?: string;
};

/** Try a 1-token ping against each model; returns first working + full report. */
export async function probeModels(input?: {
  models?: string[];
  location?: string;
}): Promise<{
  location: string;
  project: string;
  mode: "vertex" | "api_key";
  workingModel: string | null;
  results: HealthProbeResult[];
}> {
  const location = input?.location || resolveLocation();
  const models = input?.models?.length
    ? input.models
    : [...new Set([resolveModelId(), ...FALLBACK_MODELS])];
  const keys = listApiKeys();
  const mode = keys.length ? "api_key" : "vertex";
  const keyPasses = keys.length ? keys : [undefined];
  const results: HealthProbeResult[] = [];
  let workingModel: string | null = null;

  for (let k = 0; k < keyPasses.length; k++) {
    const key = keyPasses[k];
    if (key) promoteApiKey(key);
    const ai = getAiClient(location);
    const keyTag = key ? `api:${key.slice(0, 10)}…` : "vertex";

    for (const model of models) {
      const started = Date.now();
      try {
        const res = await ai.models.generateContent({
          model,
          contents: "Reply with exactly: OK",
          config: {
            temperature: 0,
            maxOutputTokens: 8,
          },
        });
        const text =
          res.text ||
          res.candidates?.[0]?.content?.parts
            ?.map((p) => ("text" in p ? String(p.text || "") : ""))
            .join("") ||
          "";
        results.push({
          model,
          location,
          ok: true,
          ms: Date.now() - started,
          sample: text.slice(0, 40),
        });
        if (!workingModel) {
          workingModel = model;
          setWorkingModel(model);
        }
        console.info(
          `[ai] HEALTH ok model=${model} auth=${keyTag} ms=${Date.now() - started}`,
        );
      } catch (err) {
        const logged = logModelFailure(model, err, location);
        results.push({
          model,
          location,
          ok: false,
          ms: Date.now() - started,
          status: logged.status,
          message: logged.message,
        });
      }
    }

    if (workingModel) break;
    if (k < keyPasses.length - 1) {
      console.warn(`[ai] HEALTH primary key failed — trying fallback key`);
    }
  }

  return {
    location,
    project: resolveProject(),
    mode,
    workingModel,
    results,
  };
}

export const MODEL_ID = resolveModelId();
