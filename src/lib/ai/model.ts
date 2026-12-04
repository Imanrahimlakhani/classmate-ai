/**
 * Single entry point for all Gemini calls.
 * Supports Vertex AI (ADC) or Gemini Developer API (GEMINI_API_KEY).
 */
import { GoogleGenAI } from "@google/genai";
import { config } from "@/lib/config";

const FALLBACK_MODELS = [
  "gemini-3.5-flash",
  "gemini-2.0-flash",
  "gemini-2.0-flash-001",
  "gemini-1.5-flash-002",
] as const;

/** Models known broken / unavailable on this buildathon project. */
const BLOCKED_MODELS = new Set([
  "gemini-2.5-flash",
  "gemini-1.5-flash",
  "gemini-1.5-pro",
]);

export type GenerateContentParams = {
  model?: string;
  contents: unknown;
  config?: Record<string, unknown>;
};

type GeminiGlobals = typeof globalThis & {
  __classmateAiClient?: GoogleGenAI;
  __classmateAiClientKey?: string;
};

function resolveModelId(preferred?: string): string {
  const raw = (
    preferred ||
    process.env.GEMINI_MODEL ||
    process.env.MODEL_ID ||
    config.gemini.model ||
    "gemini-3.5-flash"
  ).trim();
  if (BLOCKED_MODELS.has(raw)) {
    console.warn(`[ai] blocked model "${raw}" → gemini-3.5-flash`);
    return "gemini-3.5-flash";
  }
  return raw;
}

function resolveFastModelId(): string {
  const raw = (
    process.env.GEMINI_FAST_MODEL ||
    process.env.MODEL_ID ||
    config.gemini.fastModel ||
    resolveModelId()
  ).trim();
  if (BLOCKED_MODELS.has(raw)) return resolveModelId();
  return raw;
}

function resolveLocation(): string {
  const loc = (
    process.env.GOOGLE_CLOUD_LOCATION ||
    config.gcp.location ||
    "us-central1"
  ).trim();
  // "global" often 404s publisher models on this project — prefer regional.
  if (loc === "global" && !process.env.GEMINI_ALLOW_GLOBAL) {
    return "us-central1";
  }
  return loc;
}

function clientCacheKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) return `api:${apiKey.slice(0, 8)}`;
  return `vertex:${config.gcp.projectId}:${resolveLocation()}`;
}

export function getAiClient(): GoogleGenAI {
  const g = globalThis as GeminiGlobals;
  const key = clientCacheKey();
  if (g.__classmateAiClient && g.__classmateAiClientKey === key) {
    return g.__classmateAiClient;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const client = apiKey
    ? new GoogleGenAI({ apiKey })
    : new GoogleGenAI({
        vertexai: true,
        project: config.gcp.projectId,
        location: resolveLocation(),
      });

  g.__classmateAiClient = client;
  g.__classmateAiClientKey = key;
  return client;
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
  return [...new Set(chain.filter((m) => !BLOCKED_MODELS.has(m)))];
}

function isRetryableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes("not found") ||
    lower.includes("404") ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("unavailable") ||
    lower.includes("500") ||
    lower.includes("503") ||
    lower.includes("deadline") ||
    lower.includes("publisher model")
  );
}

export function friendlyAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/not found|publisher model|404/i.test(msg)) {
    return "The AI model is temporarily unavailable. Tap Retry in a moment.";
  }
  if (/429|resource_exhausted|quota/i.test(msg)) {
    return "We're a bit busy right now. Wait a few seconds and Retry.";
  }
  if (/timeout|deadline|aborted/i.test(msg)) {
    return "That took too long. Tap Retry — your question is saved.";
  }
  if (/permission|403|unauth/i.test(msg)) {
    return "AI access isn't configured for this project. Ask your admin to enable Vertex AI.";
  }
  // Never dump raw JSON / stack to the UI
  if (msg.trim().startsWith("{") || msg.includes('"error"')) {
    return "Something went wrong on our side. Tap Retry.";
  }
  return msg.length > 160 ? `${msg.slice(0, 157)}…` : msg || "Something went wrong. Tap Retry.";
}

/**
 * generateContent with automatic model fallback on 404/429/5xx.
 */
export async function generateWithFallback(
  params: GenerateContentParams,
): Promise<Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>> {
  const ai = getAiClient();
  const chain = modelFallbackChain(params.model);
  let lastError: unknown;

  for (let i = 0; i < chain.length; i++) {
    const model = chain[i]!;
    try {
      return await ai.models.generateContent({
        model,
        contents: params.contents as never,
        config: params.config as never,
      });
    } catch (err) {
      lastError = err;
      const retry = isRetryableModelError(err) && i < chain.length - 1;
      console.warn(
        `[ai] model ${model} failed${retry ? ` → trying ${chain[i + 1]}` : ""}:`,
        err instanceof Error ? err.message : err,
      );
      if (!retry) break;
    }
  }

  throw new Error(friendlyAiError(lastError));
}

export const MODEL_ID = resolveModelId();
