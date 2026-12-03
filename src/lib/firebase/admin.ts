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

function createAdminApp(): App {
  const projectId = config.firebase.projectId;
  const serviceAccount = parseServiceAccountFromEnv();

  if (serviceAccount) {
    return initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId ?? projectId,
    });
  }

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