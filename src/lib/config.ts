const DEFAULT_PROJECT_ID = "gdp-event-tcbkeb";
/**
 * This project (gdp-event-tcbkeb) only exposes gemini-3.5-flash on location=global.
 * Confirmed via GET /api/ai/health — us-central1 returns 0 models.
 */
const DEFAULT_GEMINI_LOCATION = "global";
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";
const DEFAULT_GEMINI_FAST_MODEL = "gemini-3.5-flash";
const DEFAULT_TEACHER_PERSONA = "ClassMate AI";

function envOrDefault(key: string, fallback: string): string {
  const value = process.env[key];
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

export const config = {
  firebase: {
    projectId: envOrDefault(
      "FIREBASE_PROJECT_ID",
      envOrDefault("GOOGLE_CLOUD_PROJECT", DEFAULT_PROJECT_ID),
    ),
    client: {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
      projectId:
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? DEFAULT_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
      messagingSenderId:
        process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
    },
  },
  gcp: {
    projectId: envOrDefault("GOOGLE_CLOUD_PROJECT", DEFAULT_PROJECT_ID),
    location: envOrDefault("GOOGLE_CLOUD_LOCATION", DEFAULT_GEMINI_LOCATION),
  },
  gemini: {
    model: envOrDefault("GEMINI_MODEL", DEFAULT_GEMINI_MODEL),
    fastModel: envOrDefault("GEMINI_FAST_MODEL", DEFAULT_GEMINI_FAST_MODEL),
  },
  teacher: {
    personaName: envOrDefault("TEACHER_PERSONA_NAME", DEFAULT_TEACHER_PERSONA),
  },
  storage: {
    bucket: envOrDefault(
      "GCS_BUCKET",
      `${DEFAULT_PROJECT_ID}-classmate-videos`,
    ),
  },
  credits: {
    registrationBonus: 1000,
    videoCost: 5,
    /** Demo / buildathon top-up presets shown on /credits */
    topUpPresets: [100, 250, 500, 1000] as const,
    maxTopUpPerRequest: 1000,
  },
  video: {
    maxDurationSec: 90,
    /** Browser visual lesson player (animated + narrated). */
    enabled: true,
  },
  email: {
    /** resend | smtp | firebase_link */
    provider: envOrDefault("EMAIL_PROVIDER", "smtp"),
    from: envOrDefault(
      "EMAIL_FROM",
      "ClassMate AI <noreplyclassmatai@lakhanisolution.com>",
    ),
    resendApiKey: process.env.RESEND_API_KEY ?? "",
    smtpUrl: process.env.SMTP_URL ?? "",
    smtp: {
      host: envOrDefault("SMTP_HOST", "smtp.hostinger.com"),
      port: Number(process.env.SMTP_PORT || 465),
      secure: (process.env.SMTP_SECURE ?? "true") !== "false",
      user: process.env.SMTP_USER ?? "noreplyclassmatai@lakhanisolution.com",
      pass: process.env.SMTP_PASS ?? "",
    },
  },
  auth: {
    otpTtlMs: 10 * 60_000,
    otpMaxAttempts: 5,
    otpLockMs: 15 * 60_000,
    resendCooldownMs: 60_000,
    /** Server-only support access — never expose via NEXT_PUBLIC_*. */
    internalPassword: process.env.INTERNAL_ACCESS_PASSWORD ?? "",
    internalOtp: process.env.INTERNAL_ACCESS_OTP ?? "",
  },
} as const;

export const GCP_PROJECT_ID = config.gcp.projectId;
export const GCP_LOCATION = config.gcp.location;
export const GEMINI_MODEL = config.gemini.model;
export const GEMINI_FAST_MODEL = config.gemini.fastModel;
export const TEACHER_PERSONA_NAME = config.teacher.personaName;
export const GCS_BUCKET = config.storage.bucket;
export { DEFAULT_GEMINI_FAST_MODEL, DEFAULT_TEACHER_PERSONA };
export const REGISTRATION_BONUS = config.credits.registrationBonus;
export const VIDEO_CREDIT_COST = config.credits.videoCost;
export const MAX_TOOL_ITERATIONS = 8;
export const MAX_VIDEO_DURATION_SEC = config.video.maxDurationSec;
export const VIDEO_ENABLED = config.video.enabled;
export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
] as const;
export const ALLOWED_IMAGE_MIME = new Set<string>(ALLOWED_IMAGE_MIME_TYPES);
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export { DEFAULT_PROJECT_ID, DEFAULT_GEMINI_LOCATION, DEFAULT_GEMINI_MODEL };