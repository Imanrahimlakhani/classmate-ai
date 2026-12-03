import { GoogleGenAI } from "@google/genai";
import {
  GCP_LOCATION,
  GCP_PROJECT_ID,
  GEMINI_MODEL,
  config,
  DEFAULT_GEMINI_MODEL,
} from "@/lib/config";

type GeminiGlobals = typeof globalThis & {
  __classmateGeminiClient?: GoogleGenAI;
};

const globalForGemini = globalThis as GeminiGlobals;

export function getGeminiClient(): GoogleGenAI {
  if (globalForGemini.__classmateGeminiClient) {
    return globalForGemini.__classmateGeminiClient;
  }

  const client = new GoogleGenAI({
    vertexai: true,
    project: GCP_PROJECT_ID,
    location: GCP_LOCATION,
  });

  globalForGemini.__classmateGeminiClient = client;
  return client;
}

export function getGenAI(): GoogleGenAI {
  return getGeminiClient();
}

export function getGeminiModelName(): string {
  return process.env.GEMINI_MODEL || config.gemini.model || GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
}