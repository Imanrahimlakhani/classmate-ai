import { Storage } from "@google-cloud/storage";
import { GCS_BUCKET, GCP_PROJECT_ID } from "@/lib/config";

let storage: Storage | null = null;

function getStorage(): Storage {
  if (!storage) {
    storage = new Storage({ projectId: GCP_PROJECT_ID });
  }
  return storage;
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
  await getStorage().bucket(bucketName).upload(localPath, {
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
  const [url] = await getStorage()
    .bucket(bucketName)
    .file(objectPath)
    .getSignedUrl({
      version: "v4",
      action: "read",
      expires: Date.now() + expiresMinutes * 60 * 1000,
    });
  return url;
}