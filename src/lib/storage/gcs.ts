import fs from "fs";
import path from "path";
import { Storage } from "@google-cloud/storage";
import { GoogleAuth, Impersonated } from "google-auth-library";
import { GCS_BUCKET, GCP_PROJECT_ID } from "@/lib/config";

const SIGNER_SA =
  process.env.GCS_SIGNER_SERVICE_ACCOUNT ||
  `classmate-runtime@${GCP_PROJECT_ID}.iam.gserviceaccount.com`;

function resolveCredentialsPath(): string | undefined {
  // Prefer an explicit GCS signer key so Firebase Admin can keep using ADC.
  const candidates = [
    process.env.GCS_CREDENTIALS_PATH?.trim(),
    process.env.GCS_KEY_FILENAME?.trim(),
    path.join(process.cwd(), "secrets", "classmate-runtime-key.json"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return undefined;
}

function loadServiceAccount():
  | { client_email: string; private_key: string; project_id?: string }
  | undefined {
  const credentialsPath = resolveCredentialsPath();
  if (!credentialsPath) return undefined;
  try {
    const parsed = JSON.parse(fs.readFileSync(credentialsPath, "utf8")) as {
      client_email?: string;
      private_key?: string;
      project_id?: string;
    };
    if (!parsed.client_email || !parsed.private_key) return undefined;
    return {
      client_email: parsed.client_email,
      private_key: parsed.private_key,
      project_id: parsed.project_id,
    };
  } catch {
    return undefined;
  }
}

function baseStorage(): Storage {
  const credentials = loadServiceAccount();
  if (credentials) {
    return new Storage({ projectId: GCP_PROJECT_ID, credentials });
  }
  return new Storage({ projectId: GCP_PROJECT_ID });
}

async function impersonatedStorage(): Promise<Storage | null> {
  try {
    const credentials = loadServiceAccount();
    if (credentials) {
      // Direct signer SA key — can upload and sign without impersonation.
      if (credentials.client_email.toLowerCase() === SIGNER_SA.toLowerCase()) {
        return new Storage({ projectId: GCP_PROJECT_ID, credentials });
      }
    }

    const auth = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
      ...(credentials ? { credentials } : {}),
    });
    const sourceClient = await auth.getClient();
    const email =
      "email" in sourceClient && typeof sourceClient.email === "string"
        ? sourceClient.email
        : undefined;
    if (email && email.toLowerCase() === SIGNER_SA.toLowerCase()) {
      return new Storage({
        projectId: GCP_PROJECT_ID,
        authClient: sourceClient as never,
      });
    }

    const impersonated = new Impersonated({
      sourceClient: sourceClient as never,
      targetPrincipal: SIGNER_SA,
      lifetime: 3600,
      delegates: [],
      targetScopes: [
        "https://www.googleapis.com/auth/devstorage.full_control",
        "https://www.googleapis.com/auth/cloud-platform",
      ],
    });
    await impersonated.getAccessToken();
    return new Storage({
      projectId: GCP_PROJECT_ID,
      authClient: impersonated as never,
    });
  } catch (error) {
    console.warn(
      "Service account impersonation unavailable; falling back to key/ADC storage.",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

let cachedSigner: Storage | null | undefined;
let cachedSignerAt = 0;
const SIGNER_CACHE_MS = 10 * 60 * 1000;

async function getSignerStorage(): Promise<Storage> {
  const fresh =
    cachedSigner !== undefined && Date.now() - cachedSignerAt < SIGNER_CACHE_MS;
  if (fresh && cachedSigner) return cachedSigner;

  const impersonated = await impersonatedStorage();
  if (impersonated) {
    cachedSigner = impersonated;
    cachedSignerAt = Date.now();
    return impersonated;
  }

  const fallback = baseStorage();
  cachedSigner = fallback;
  cachedSignerAt = Date.now();
  return fallback;
}

export function getBucketName(): string {
  if (!GCS_BUCKET) {
    throw new Error("GCS_BUCKET is not configured.");
  }
  return GCS_BUCKET;
}

export async function uploadVideo(
  localPath: string,
  destinationPath: string,
  contentType = "video/mp4",
): Promise<string> {
  return uploadVideoFile(localPath, destinationPath, contentType);
}

export async function uploadVideoFile(
  localPath: string,
  destinationPath: string,
  contentType = "video/mp4",
): Promise<string> {
  const bucketName = getBucketName();
  const storage = await getSignerStorage();
  await storage.bucket(bucketName).upload(localPath, {
    destination: destinationPath,
    metadata: { contentType, cacheControl: "private, max-age=3600" },
    resumable: false,
  });
  return `gs://${bucketName}/${destinationPath}`;
}

export async function uploadBuffer(
  data: Buffer,
  destinationPath: string,
  contentType: string,
): Promise<string> {
  const bucketName = getBucketName();
  const storage = await getSignerStorage();
  await storage.bucket(bucketName).file(destinationPath).save(data, {
    contentType,
    resumable: false,
    metadata: { cacheControl: "private, max-age=3600" },
  });
  return `gs://${bucketName}/${destinationPath}`;
}

export async function getSignedUrl(
  objectPath: string,
  expiresInMinutes = 60,
): Promise<string> {
  return getSignedVideoUrl(objectPath, expiresInMinutes);
}

export async function getSignedVideoUrl(
  storagePath: string,
  expiresMinutes = 60,
): Promise<string> {
  const bucketName = getBucketName();
  const objectPath = storagePath.replace(/^gs:\/\/[^/]+\//, "");
  const storage = await getSignerStorage();

  try {
    const [url] = await storage
      .bucket(bucketName)
      .file(objectPath)
      .getSignedUrl({
        version: "v4",
        action: "read",
        expires: Date.now() + expiresMinutes * 60 * 1000,
      });
    return url;
  } catch (error) {
    // Force a fresh auth client on the next attempt.
    cachedSigner = undefined;
    cachedSignerAt = 0;
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Cannot sign video URL (${detail}). Ensure GOOGLE_APPLICATION_CREDENTIALS points to ${SIGNER_SA} or grant roles/iam.serviceAccountTokenCreator for impersonation.`,
    );
  }
}
