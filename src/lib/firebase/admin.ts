import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import {
  cert,
  getApps,
  initializeApp,
  applicationDefault,
  type App,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { config } from "@/lib/config";

type AdminGlobals = typeof globalThis & {
  __classmateAdminApp?: App;
};

const globalForAdmin = globalThis as AdminGlobals;

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || !raw.trim()) {
    return null;
  }
  try {
    return JSON.parse(raw) as ServiceAccount;
  } catch {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT_JSON is set but is not valid JSON.",
    );
  }
}

function loadServiceAccountFile(): ServiceAccount | null {
  const candidates = [
    process.env.FIREBASE_ADMIN_CREDENTIALS_PATH,
    resolve(process.cwd(), "secrets", "firebase-adminsdk-key.json"),
  ].filter(Boolean) as string[];

  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      return JSON.parse(readFileSync(path, "utf8")) as ServiceAccount;
    } catch (err) {
      console.error(`[firebase-admin] failed to read ${path}`, err);
    }
  }
  return null;
}

function createAdminApp(): App {
  const projectId = config.firebase.projectId;
  const serviceAccount =
    parseServiceAccountFromEnv() || loadServiceAccountFile();

  if (serviceAccount) {
    console.info(
      `[firebase-admin] using service account ${(serviceAccount as { clientEmail?: string; client_email?: string }).clientEmail || (serviceAccount as { client_email?: string }).client_email || "(json)"}`,
    );
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId ?? projectId,
    });
  }

  console.warn(
    "[firebase-admin] no adminsdk key found — falling back to applicationDefault()",
  );
  return initializeApp({
    credential: applicationDefault(),
    projectId,
  });
}

export function getAdminApp(): App {
  if (globalForAdmin.__classmateAdminApp) {
    return globalForAdmin.__classmateAdminApp;
  }

  const existing = getApps()[0];
  const app = existing ?? createAdminApp();
  globalForAdmin.__classmateAdminApp = app;
  return app;
}

const adminApp = getAdminApp();

export const adminAuth: Auth = getAuth(adminApp);

function createAdminDb(): Firestore {
  const db = getFirestore(adminApp);
  try {
    db.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Hot reload may re-init after settings were already applied.
  }
  return db;
}

export const adminDb: Firestore = createAdminDb();

export function getAdminDb(): Firestore {
  return adminDb;
}
