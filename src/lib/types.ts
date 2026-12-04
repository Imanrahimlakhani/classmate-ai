export type LessonInputType = "TEXT" | "CAMERA" | "UPLOAD";

export type InputType = LessonInputType;

export type PreferredLanguage = "en" | "ur";

export type ExplanationMode =
  | "concise"
  | "standard"
  | "detailed"
  | "written"
  | "video";

export type VerificationStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "NEEDS_CLARIFICATION"
  | "UNVERIFIED";

export type VideoSceneType =
  | "INTRO"
  | "QUESTION"
  | "CONCEPT"
  | "FORMULA"
  | "SOLUTION_STEP"
  | "DIAGRAM"
  | "SUMMARY"
  | "ENDING";

export type CreditTransactionType =
  | "REGISTRATION_BONUS"
  | "VIDEO_CHARGE"
  | "VIDEO_REFUND"
  | "MANUAL_ADJUSTMENT";

export type VideoGenerationStatus =
  | "PENDING"
  | "QUEUED"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "REFUNDED";

import type { LearnerLearning, LearnerProfile } from "@/lib/learner/types";

export interface UserProfile {
  uid: string;
  email?: string | null;
  name?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  credits: number;
  preferredLanguage?: string;
  learningLevel?: string;
  /** Email verified via OTP or Google. */
  emailVerified?: boolean;
  /** Alias used by auth UX; mirrors profile.onboardingCompleted when set. */
  onboardingComplete?: boolean;
  /** Learner stage for theming; null until onboarding. */
  stage?: import("@/lib/learner/types").LearnerStage | null;
  /** Kid onboarding + personalization (users/{uid}.profile). */
  profile?: LearnerProfile | null;
  /** Long-term learning memory (users/{uid}.learning). */
  learning?: LearnerLearning | null;
  registrationBonusAwarded?: boolean;
  /** One-time bump to ≥1000 credits for existing accounts */
  creditPack1000Awarded?: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CreditTransaction {
  id: string;
  userId: string;
  type: CreditTransactionType;
  amount: number;
  balanceAfter: number;
  lessonId?: string;
  generationId?: string;
  note?: string;
  createdAt: Date | string;
}

export interface VideoGeneration {
  id: string;
  userId: string;
  lessonId: string;
  status: VideoGenerationStatus;
  gcsPath?: string;
  signedUrl?: string;
  durationSec?: number;
  errorMessage?: string;
  refundStatus: "NONE" | "PENDING" | "REFUNDED";
  createdAt: Date | string;
  updatedAt: Date | string;
}