import { GEMINI_FAST_MODEL, GEMINI_MODEL } from "@/lib/config";

export function getStrongModel(): string {
  return process.env.GEMINI_MODEL || GEMINI_MODEL;
}

export function getFastModel(): string {
  return process.env.GEMINI_FAST_MODEL || GEMINI_FAST_MODEL || getStrongModel();
}
