import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { REGISTRATION_BONUS, VIDEO_CREDIT_COST } from "@/lib/config";
import type { CreditTransaction, UserProfile } from "@/lib/types";

export { VIDEO_CREDIT_COST, REGISTRATION_BONUS };

const USERS = "users";
const CREDIT_TRANSACTIONS = "creditTransactions";

function userRef(uid: string) {
  return adminDb.collection(USERS).doc(uid);
}

function creditTxnRef(id: string) {
  return adminDb.collection(CREDIT_TRANSACTIONS).doc(id);
}

type EnsureUserInput = {
  uid: string;
  email: string;
  displayName?: string | null;
  photoURL?: string | null;
  emailVerified?: boolean;
};

export async function ensureUserWithBonus(
  input: EnsureUserInput,
): Promise<UserProfile>;
export async function ensureUserWithBonus(
  uid: string,
  profile: Pick<UserProfile, "email" | "displayName" | "photoURL">,
): Promise<UserProfile>;
export async function ensureUserWithBonus(
  uidOrInput: string | EnsureUserInput,
  profile?: Pick<UserProfile, "email" | "displayName" | "photoURL">,
): Promise<UserProfile> {
  const input: EnsureUserInput =
    typeof uidOrInput === "string"
      ? {
          uid: uidOrInput,
          email: profile?.email ?? "",
          displayName: profile?.displayName,
          photoURL: profile?.photoURL,
        }
      : uidOrInput;

  const ref = userRef(input.uid);

  return adminDb.runTransaction(async (txn) => {
    const snap = await txn.get(ref);
    const nowIso = new Date().toISOString();
    const now = FieldValue.serverTimestamp();

    if (snap.exists) {
      const data = snap.data()!;
      const incomingName = input.displayName?.trim() || null;
      const existingName =
        typeof data.displayName === "string" ? data.displayName.trim() : "";
      const preferIncoming =
        incomingName &&
        !incomingName.includes("@") &&
        (!existingName || existingName.includes("@"));
      const updates: Record<string, unknown> = {
        email: input.email || data.email,
        displayName: preferIncoming
          ? incomingName
          : incomingName && !incomingName.includes("@")
            ? incomingName
            : existingName || incomingName || input.email.split("@")[0],
        name:
          data.name ||
          (preferIncoming
            ? incomingName
            : existingName || incomingName || input.email.split("@")[0]),
        photoURL: input.photoURL ?? data.photoURL,
        updatedAt: nowIso,
      };
      if (input.emailVerified === true && !data.emailVerified) {
        updates.emailVerified = true;
      }
      const nestedComplete = Boolean(
        (data.profile as { onboardingCompleted?: boolean } | undefined)
          ?.onboardingCompleted,
      );
      if (data.onboardingComplete === undefined) {
        updates.onboardingComplete = nestedComplete;
      } else if (nestedComplete && data.onboardingComplete !== true) {
        // Heal legacy docs where nested profile is complete but root flag is false.
        updates.onboardingComplete = true;
      }
      if (data.stage === undefined) {
        updates.stage = null;
      }

      if (!data.registrationBonusAwarded && Number(data.credits ?? 0) === 0) {
        updates.credits = REGISTRATION_BONUS;
        updates.registrationBonusAwarded = true;
        const bonusRef = creditTxnRef(`reg_${input.uid}`);
        const bonusSnap = await txn.get(bonusRef);
        if (!bonusSnap.exists) {
          txn.set(bonusRef, {
            userId: input.uid,
            type: "REGISTRATION_BONUS",
            amount: REGISTRATION_BONUS,
            balanceAfter: REGISTRATION_BONUS,
            note: "Welcome bonus",
            createdAt: now,
          });
        }
      }

      // One-time bump so existing demo users also get at least 1000 credits.
      const currentCredits = Number(
        updates.credits !== undefined ? updates.credits : (data.credits ?? 0),
      );
      if (!data.creditPack1000Awarded && currentCredits < REGISTRATION_BONUS) {
        updates.credits = REGISTRATION_BONUS;
        updates.creditPack1000Awarded = true;
        updates.registrationBonusAwarded = true;
        const packRef = creditTxnRef(`pack1000_${input.uid}`);
        const packSnap = await txn.get(packRef);
        if (!packSnap.exists) {
          txn.set(packRef, {
            userId: input.uid,
            type: "MANUAL_ADJUSTMENT",
            amount: REGISTRATION_BONUS - currentCredits,
            balanceAfter: REGISTRATION_BONUS,
            note: "Buildathon starter pack (1000 credits)",
            createdAt: now,
          });
        }
      }

      txn.set(ref, updates, { merge: true });
      const merged = { ...data, ...updates } as UserProfile;
      merged.uid = input.uid;
      return merged;
    }

    const bonusRef = creditTxnRef(`reg_${input.uid}`);
    const bonusSnap = await txn.get(bonusRef);
    if (!bonusSnap.exists) {
      txn.set(bonusRef, {
        userId: input.uid,
        type: "REGISTRATION_BONUS",
        amount: REGISTRATION_BONUS,
        balanceAfter: REGISTRATION_BONUS,
        note: "Welcome bonus",
        createdAt: now,
      });
    }

    const displayName =
      input.displayName || input.email.split("@")[0] || "Student";
    const created: UserProfile = {
      uid: input.uid,
      email: input.email,
      name: displayName,
      displayName,
      photoURL: input.photoURL ?? null,
      credits: REGISTRATION_BONUS,
      preferredLanguage: "en",
      learningLevel: "intermediate",
      emailVerified: Boolean(input.emailVerified),
      onboardingComplete: false,
      stage: null,
      registrationBonusAwarded: true,
      creditPack1000Awarded: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    txn.set(ref, created);
    return created;
  });
}

export async function topUpCredits(
  uid: string,
  amount: number,
  note = "Demo credit top-up",
): Promise<UserProfile> {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("INVALID_AMOUNT");
  }
  const max = 1000;
  if (amount > max) {
    throw new Error("AMOUNT_TOO_LARGE");
  }

  const ref = userRef(uid);
  const txnId = `topup_${uid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return adminDb.runTransaction(async (txn) => {
    const snap = await txn.get(ref);
    if (!snap.exists) {
      throw new Error("USER_NOT_FOUND");
    }
    const data = snap.data()!;
    const current = Number(data.credits ?? 0);
    const balanceAfter = current + amount;
    const nowIso = new Date().toISOString();

    txn.update(ref, {
      credits: balanceAfter,
      updatedAt: nowIso,
    });
    txn.set(creditTxnRef(txnId), {
      userId: uid,
      type: "MANUAL_ADJUSTMENT",
      amount,
      balanceAfter,
      note,
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      ...(data as UserProfile),
      uid,
      credits: balanceAfter,
      updatedAt: nowIso,
    };
  });
}

export async function getUserCredits(uid: string): Promise<number> {
  const snap = await userRef(uid).get();
  if (!snap.exists) return 0;
  return Number(snap.data()?.credits ?? 0);
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const snap = await userRef(uid).get();
  if (!snap.exists) return null;
  return { ...(snap.data() as UserProfile), uid };
}

export async function updateUserSettings(
  uid: string,
  settings: Partial<
    Pick<UserProfile, "preferredLanguage" | "learningLevel" | "displayName">
  >,
): Promise<void> {
  await userRef(uid).set(
    {
      ...settings,
      updatedAt: new Date().toISOString(),
    },
    { merge: true },
  );
}

export async function saveLearnerProfile(
  uid: string,
  learner: import("@/lib/learner/types").LearnerProfile,
  learning?: import("@/lib/learner/types").LearnerLearning,
): Promise<UserProfile> {
  const {
    preferredLanguageFromLearner,
  } = await import("@/lib/learner/types");
  const now = new Date().toISOString();
  const profile = {
    ...learner,
    onboardingCompleted: true,
    updatedAt: now,
  };
  const payload: Record<string, unknown> = {
    profile,
    onboardingComplete: true,
    stage: profile.stage ?? null,
    name: profile.nickname || profile.name || undefined,
    displayName: profile.nickname || profile.name || undefined,
    preferredLanguage: preferredLanguageFromLearner(profile),
    learningLevel: profile.accessibility?.simplerWords
      ? "beginner"
      : "intermediate",
    updatedAt: now,
  };
  if (learning) {
    payload.learning = { ...learning, updatedAt: now };
  }
  await userRef(uid).set(payload, { merge: true });
  const next = await getUserProfile(uid);
  if (!next) throw new Error("Failed to save learner profile.");
  return next;
}

export async function saveLearnerLearning(
  uid: string,
  learning: import("@/lib/learner/types").LearnerLearning,
): Promise<void> {
  const now = new Date().toISOString();
  await userRef(uid).set(
    {
      learning: { ...learning, updatedAt: now },
      updatedAt: now,
    },
    { merge: true },
  );
}

function chargeTxnId(generationId: string): string {
  return `video_charge_${generationId}`;
}

function refundTxnId(generationId: string): string {
  return `video_refund_${generationId}`;
}

type ChargeInput = {
  uid: string;
  generationId: string;
  lessonId: string;
  clientRequestId: string;
};

/**
 * Create a visual job without charging. Charge only when status becomes Ready/COMPLETED.
 */
export async function enqueueVisualGeneration(input: ChargeInput): Promise<{
  credits: number;
}> {
  const userDoc = userRef(input.uid);
  const genRef = adminDb.collection("videoGenerations").doc(input.generationId);
  const idempotencyRef = adminDb
    .collection("videoRequestIds")
    .doc(`${input.uid}_${input.clientRequestId}`);

  const credits = await adminDb.runTransaction(async (txn) => {
    const [userSnap, idemSnap, genSnap] = await Promise.all([
      txn.get(userDoc),
      txn.get(idempotencyRef),
      txn.get(genRef),
    ]);

    if (!userSnap.exists) {
      throw new Error("User profile not found.");
    }
    if (idemSnap.exists) {
      const existing = idemSnap.data() as { generationId: string };
      throw new Error(`DUPLICATE_REQUEST:${existing.generationId}`);
    }
    if (genSnap.exists) {
      throw new Error("Generation record already exists.");
    }

    const currentCredits = Number(userSnap.data()?.credits ?? 0);
    if (currentCredits < VIDEO_CREDIT_COST) {
      throw new Error("INSUFFICIENT_CREDITS");
    }

    const now = new Date().toISOString();
    txn.set(genRef, {
      generationId: input.generationId,
      userId: input.uid,
      lessonId: input.lessonId,
      clientRequestId: input.clientRequestId,
      status: "QUEUED",
      kind: "visual_lesson",
      creditsCharged: 0,
      chargePending: true,
      refundStatus: "NONE",
      progressPct: 1,
      progressLabel: "Queued",
      createdAt: now,
      updatedAt: now,
    });
    txn.set(idempotencyRef, {
      generationId: input.generationId,
      createdAt: now,
    });
    return currentCredits;
  });

  return { credits };
}

export async function chargeVideoCredits(
  input: ChargeInput,
): Promise<{ credits: number }>;
export async function chargeVideoCredits(
  uid: string,
  generationId: string,
  lessonId: string,
): Promise<CreditTransaction>;
export async function chargeVideoCredits(
  uidOrInput: string | ChargeInput,
  generationId?: string,
  lessonId?: string,
): Promise<{ credits: number } | CreditTransaction> {
  if (typeof uidOrInput === "object") {
    return chargeVideoCreditsApi(uidOrInput);
  }
  return chargeVideoCreditsCore(uidOrInput, generationId!, lessonId!);
}

async function chargeVideoCreditsCore(
  uid: string,
  generationId: string,
  lessonId: string,
): Promise<CreditTransaction> {
  const userDoc = userRef(uid);
  const chargeRef = creditTxnRef(chargeTxnId(generationId));

  return adminDb.runTransaction(async (txn) => {
    const [userSnap, chargeSnap] = await Promise.all([
      txn.get(userDoc),
      txn.get(chargeRef),
    ]);

    if (chargeSnap.exists) {
      const existing = chargeSnap.data()!;
      return {
        id: chargeRef.id,
        userId: uid,
        type: "VIDEO_CHARGE",
        amount: Number(existing.amount),
        balanceAfter: Number(existing.balanceAfter),
        lessonId: existing.lessonId as string,
        generationId,
        createdAt: existing.createdAt?.toDate?.() ?? new Date(),
      };
    }

    if (!userSnap.exists) {
      throw new Error("User not found. Register before generating video.");
    }

    const currentCredits = Number(userSnap.data()?.credits ?? 0);
    if (currentCredits < VIDEO_CREDIT_COST) {
      throw new Error("INSUFFICIENT_CREDITS");
    }

    const balanceAfter = currentCredits - VIDEO_CREDIT_COST;
    const now = FieldValue.serverTimestamp();

    txn.update(userDoc, { credits: balanceAfter, updatedAt: new Date().toISOString() });
    txn.set(chargeRef, {
      userId: uid,
      type: "VIDEO_CHARGE",
      amount: -VIDEO_CREDIT_COST,
      balanceAfter,
      lessonId,
      generationId,
      createdAt: now,
    });

    return {
      id: chargeRef.id,
      userId: uid,
      type: "VIDEO_CHARGE",
      amount: -VIDEO_CREDIT_COST,
      balanceAfter,
      lessonId,
      generationId,
      createdAt: new Date(),
    };
  });
}

async function chargeVideoCreditsApi(
  input: ChargeInput,
): Promise<{ credits: number }> {
  const userDoc = userRef(input.uid);
  const genRef = adminDb.collection("videoGenerations").doc(input.generationId);
  const idempotencyRef = adminDb
    .collection("videoRequestIds")
    .doc(`${input.uid}_${input.clientRequestId}`);
  const chargeRef = creditTxnRef(chargeTxnId(input.generationId));

  const nextCredits = await adminDb.runTransaction(async (txn) => {
    const [userSnap, idemSnap, genSnap, chargeSnap] = await Promise.all([
      txn.get(userDoc),
      txn.get(idempotencyRef),
      txn.get(genRef),
      txn.get(chargeRef),
    ]);

    if (!userSnap.exists) {
      throw new Error("User profile not found.");
    }

    if (idemSnap.exists) {
      const existing = idemSnap.data() as { generationId: string };
      throw new Error(`DUPLICATE_REQUEST:${existing.generationId}`);
    }

    if (genSnap.exists) {
      throw new Error("Generation record already exists.");
    }

    if (chargeSnap.exists) {
      return Number(
        chargeSnap.data()?.balanceAfter ?? userSnap.data()?.credits ?? 0,
      );
    }

    const currentCredits = Number(userSnap.data()?.credits ?? 0);
    if (currentCredits < VIDEO_CREDIT_COST) {
      throw new Error("INSUFFICIENT_CREDITS");
    }

    const now = new Date().toISOString();
    const nextCredits = currentCredits - VIDEO_CREDIT_COST;

    txn.update(userDoc, { credits: nextCredits, updatedAt: now });
    txn.set(genRef, {
      generationId: input.generationId,
      userId: input.uid,
      lessonId: input.lessonId,
      clientRequestId: input.clientRequestId,
      status: "QUEUED",
      kind: "visual_lesson",
      creditsCharged: VIDEO_CREDIT_COST,
      refundStatus: "NONE",
      createdAt: now,
    });
    txn.set(idempotencyRef, {
      generationId: input.generationId,
      createdAt: now,
    });
    txn.set(chargeRef, {
      userId: input.uid,
      type: "VIDEO_CHARGE",
      amount: -VIDEO_CREDIT_COST,
      balanceAfter: nextCredits,
      lessonId: input.lessonId,
      generationId: input.generationId,
      createdAt: FieldValue.serverTimestamp(),
    });

    return nextCredits;
  });

  return { credits: nextCredits };
}

export async function refundVideoCredits(
  uid: string,
  generationId: string,
): Promise<CreditTransaction | null | { refunded: boolean; credits: number }> {
  const userDoc = userRef(uid);
  const genRef = adminDb.collection("videoGenerations").doc(generationId);
  const chargeRef = creditTxnRef(chargeTxnId(generationId));
  const refundRef = creditTxnRef(refundTxnId(generationId));

  return adminDb.runTransaction(async (txn) => {
    const [userSnap, genSnap, chargeSnap, refundSnap] = await Promise.all([
      txn.get(userDoc),
      txn.get(genRef),
      txn.get(chargeRef),
      txn.get(refundRef),
    ]);

    if (!userSnap.exists) {
      throw new Error("User not found.");
    }

    if (refundSnap.exists) {
      return {
        refunded: false,
        credits: Number(userSnap.data()?.credits ?? 0),
      };
    }

    if (genSnap.exists) {
      const gen = genSnap.data() as {
        refundStatus?: string;
        creditsCharged?: number;
        userId: string;
      };
      if (gen.userId !== uid) {
        throw new Error("Generation does not belong to user.");
      }
      if (gen.refundStatus === "REFUNDED") {
        return {
          refunded: false,
          credits: Number(userSnap.data()?.credits ?? 0),
        };
      }

      const refundAmount = gen.creditsCharged || VIDEO_CREDIT_COST;
      const current = Number(userSnap.data()?.credits ?? 0);
      const next = current + refundAmount;
      const now = new Date().toISOString();

      txn.update(userDoc, { credits: next, updatedAt: now });
      txn.update(genRef, {
        refundStatus: "REFUNDED",
        status: "FAILED",
        completedAt: now,
      });
      txn.set(refundRef, {
        userId: uid,
        type: "VIDEO_REFUND",
        amount: refundAmount,
        balanceAfter: next,
        generationId,
        refundStatus: "REFUNDED",
        createdAt: FieldValue.serverTimestamp(),
      });

      return { refunded: true, credits: next };
    }

    if (!chargeSnap.exists) {
      throw new Error(`No charge found for generation ${generationId}.`);
    }

    const currentCredits = Number(userSnap.data()?.credits ?? 0);
    const balanceAfter = currentCredits + VIDEO_CREDIT_COST;
    const now = FieldValue.serverTimestamp();

    txn.update(userDoc, { credits: balanceAfter, updatedAt: new Date().toISOString() });
    txn.set(refundRef, {
      userId: uid,
      type: "VIDEO_REFUND",
      amount: VIDEO_CREDIT_COST,
      balanceAfter,
      generationId,
      refundStatus: "REFUNDED",
      createdAt: now,
    });

    return {
      id: refundRef.id,
      userId: uid,
      type: "VIDEO_REFUND",
      amount: VIDEO_CREDIT_COST,
      balanceAfter,
      generationId,
      createdAt: new Date(),
    };
  });
}