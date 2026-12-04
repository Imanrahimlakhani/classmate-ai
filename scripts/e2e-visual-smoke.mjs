/**
 * Smoke-test visual generation end-to-end via REST + Admin.
 * Usage: node scripts/e2e-visual-smoke.mjs "Solve 2x - 5 = -x - 2"
 */
import { readFileSync, writeFileSync } from "fs";
import { randomUUID } from "crypto";

const API_KEY = "AIzaSyDuSVvJ1OwEPe3TF0nLNt8vAULUJHvjTZQ";
const BASE = process.env.APP_URL || "http://localhost:3000";
const question =
  process.argv[2] || "Solve 2x - 5 = -x - 2";

async function login() {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "iman.classmate.dev@gmail.com",
        password: "ClassMateTest123!",
        returnSecureToken: true,
      }),
    },
  );
  const data = await res.json();
  if (!data.idToken) throw new Error(`login failed: ${JSON.stringify(data)}`);
  return data.idToken;
}

async function main() {
  const token = await login();
  const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  console.log("[e2e] ensure-user");
  const ensure = await fetch(`${BASE}/api/auth/ensure-user`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ displayName: "QT QA Tester" }),
  });
  console.log("[e2e] ensure-user", ensure.status, await ensure.text().then((t) => t.slice(0, 200)));

  console.log("[e2e] create written lesson via /api/lessons stream is heavy — using existing lesson or generate");
  // Create a minimal lesson doc via generate written then visual.
  // Use lessons route POST if available; else stream.
  const streamRes = await fetch(`${BASE}/api/lessons/stream`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      question,
      language: "en",
      mode: "explain",
      deliveryMode: "written",
    }),
  });
  if (!streamRes.ok || !streamRes.body) {
    throw new Error(`stream failed ${streamRes.status} ${await streamRes.text()}`);
  }

  let lessonId = null;
  const reader = streamRes.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const started = Date.now();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const parts = buf.split("\n");
    buf = parts.pop() || "";
    for (const line of parts) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      try {
        const ev = JSON.parse(raw);
        if (ev.type === "lesson" && ev.lessonId) {
          lessonId = ev.lessonId;
          console.log("[e2e] lessonId", lessonId, `t+${Date.now() - started}ms`);
        }
        if (ev.type === "error") {
          console.error("[e2e] stream error", ev);
        }
      } catch {
        /* ignore */
      }
    }
  }
  if (!lessonId) throw new Error("No lessonId from stream");

  console.log("[e2e] start visual generate (dev awaits full job)");
  const genStarted = Date.now();
  const genRes = await fetch(`${BASE}/api/videos/generate`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      lessonId,
      clientRequestId: randomUUID(),
    }),
  });
  const genText = await genRes.text();
  console.log(
    `[e2e] generate ${genRes.status} in ${Date.now() - genStarted}ms`,
    genText.slice(0, 500),
  );
  const gen = JSON.parse(genText);
  const generationId = gen.generationId || gen.generation?.generationId;
  if (!generationId) throw new Error("no generationId");

  const statusRes = await fetch(`${BASE}/api/videos/${generationId}`, {
    headers: auth,
  });
  const status = await statusRes.json();
  const g = status.generation || status;
  console.log("[e2e] final status", {
    status: g.status,
    scenes: g.visualPlan?.scenes?.length,
    readySceneCount: g.readySceneCount,
    errorMessage: g.errorMessage,
    model: g.model,
    location: g.location,
    totalMs: Date.now() - genStarted,
  });
  writeFileSync(
    "D:/Classroom AI/scripts/e2e-visual-last.json",
    JSON.stringify({ question, lessonId, generationId, generation: g }, null, 2),
  );
  if (g.status !== "COMPLETED" && g.status !== "VOICING") {
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
