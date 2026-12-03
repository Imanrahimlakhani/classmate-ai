import { Storage } from "@google-cloud/storage";
import { GoogleAuth, Impersonated } from "google-auth-library";

const PROJECT = "gdp-event-tcbkeb";
const BUCKET = "gdp-event-tcbkeb-classmate-videos";
const SA = `classmate-runtime@${PROJECT}.iam.gserviceaccount.com`;

const auth = new GoogleAuth({
  scopes: ["https://www.googleapis.com/auth/cloud-platform"],
});
const sourceClient = await auth.getClient();
const impersonated = new Impersonated({
  sourceClient,
  targetPrincipal: SA,
  lifetime: 3600,
  delegates: [],
  targetScopes: [
    "https://www.googleapis.com/auth/devstorage.full_control",
    "https://www.googleapis.com/auth/cloud-platform",
  ],
});

const storage = new Storage({ projectId: PROJECT, authClient: impersonated });
const [files] = await storage.bucket(BUCKET).getFiles({ maxResults: 5 });
console.log(
  "files",
  files.map((f) => f.name),
);
if (!files.length) {
  console.log("No files yet; creating tiny object for sign test");
  const file = storage.bucket(BUCKET).file("smoke/sign-test.txt");
  await file.save("ok", { contentType: "text/plain" });
  const [url] = await file.getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + 15 * 60 * 1000,
  });
  console.log("SIGNED_OK", url.slice(0, 80));
} else {
  const [url] = await files[0].getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + 15 * 60 * 1000,
  });
  console.log("SIGNED_OK", url.slice(0, 120));
}
