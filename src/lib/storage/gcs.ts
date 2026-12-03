import { Storage } from "@google-cloud/storage";
import { GoogleAuth, Impersonated } from "google-auth-library";
import { GCS_BUCKET, GCP_PROJECT_ID } from "@/lib/config";

const SIGNER_SA =
  process.env.GCS_SIGNER_SERVICE_ACCOUNT ||
  `classmate-runtime@${GCP_PROJECT_ID}.iam.gserviceaccount.com`;

function baseStorage() {
  return new Storage({ projectId: GCP_PROJECT_ID });
}

async function impersonatedStorage(): Promise<Storage | null> {
  try {
    const auth = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
    const sourceClient = await auth.getClient();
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
    // Probe permission early
    await impersonated.getAccessToken();
    return new Storage({
      projectId: GCP_PROJECT_ID,
      authClient: impersonated as never,
    });
  } catch (error) {
    console.warn(
      "Service account impersonation unavailable; using ADC storage fallback.",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

let cachedSigner: Storage | null | undefined;

async function getSignerStorage(): Promise<Storage | null> {
  if (cachedSigner !== undefined) return cachedSigner;
  cachedSigner = await impersonatedStorage();
  return cachedSigner;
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
  const signer = await getSignerStorage();
  const storage = signer ?? baseStorage();
  await storage.bucket(bucketName).upload(localPath, {
    destination: destinationPath,
    metadata: { contentType, cacheControl: "private, max-age=3600" },
    resumable: false,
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
  const signer = await getSignerStorage();

  if (signer) {
    const [url] = await signer
      .bucket(bucketName)
      .file(objectPath)
      .getSignedUrl({
        version: "v4",
        action: "read",
        expires: Date.now() + expiresMinutes * 60 * 1000,
      });
    return url;
  }

  throw new Error(
    `Cannot sign video URL. Grant roles/iam.serviceAccountTokenCreator on ${SIGNER_SA} to the runtime identity, then retry.`,
  );
}
