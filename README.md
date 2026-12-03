# ClassMate AI

**Your personal AI teacher.**

DevFest Pakistan 2026 Buildathon submission (GDG Live Pakistan — Agents of Change).

Students type a question, photograph it with the camera, or upload an image. A Gemini teaching agent on **Google Cloud Vertex AI / Agent Platform** explains *how* and *why* the answer works. Written explanations are free. Narrated whiteboard videos cost 5 in-app credits.

## Why this exists

Students often get answers without understanding. ClassMate AI is built as a **teaching agent** (tools, verification, structured lessons)—not a thin chatbot wrapper.

## Google Cloud credits (buildathon compulsory)

This app is billed against project **`gdp-event-tcbkeb`**.

| Item | Value |
|---|---|
| Billing account | **GDP Event Credit: Devfest buildathon** (`016156-B278E0-E1ADBD`) |
| Project | `gdp-event-tcbkeb` (1054044149487) |

### What credits are used for

| Service | Use in ClassMate AI |
|---|---|
| Vertex AI / Gemini (`aiplatform.googleapis.com`) | Teaching agent (`gemini-3.5-flash`) |
| Firebase Auth / Identity Toolkit | Student signup & login |
| Cloud Firestore | Users, lessons, credit ledger, video jobs |
| Cloud Text-to-Speech | Video narration |
| Cloud Storage | Bucket `gdp-event-tcbkeb-classmate-videos` for MP4s |
| Cloud Run + Cloud Build + Artifact Registry | Deploy / container hosting |

Full judge-facing write-up: [docs/GOOGLE_CLOUD_USAGE.md](docs/GOOGLE_CLOUD_USAGE.md).

> In-app “1000 free credits / 5 per video” are **product credits in Firestore**. Google Cloud promotional credits pay for the GCP APIs above. Cursor is the IDE; Gemini and cloud infrastructure run on Google Cloud.

## Architecture (high level)

```mermaid
flowchart LR
  student[StudentBrowser] --> nextApp[NextJs_CloudRun]
  nextApp --> firebaseAuth[FirebaseAuth]
  nextApp --> firestore[CloudFirestore]
  nextApp --> gemini[VertexGemini_Agent]
  gemini --> tools[Calc_Symbolic_Verify]
  nextApp --> tts[CloudTextToSpeech]
  nextApp --> gcs[CloudStorage_MP4]
```

## Local development

1. Node.js 22+ recommended (24 works).
2. Google Cloud SDK + ADC:
   ```bash
   gcloud auth login
   gcloud auth application-default login
   gcloud config set project gdp-event-tcbkeb
   ```
3. Copy `.env.example` → `.env.local` and fill Firebase web config.
4. `npm install && npm run dev` → http://localhost:3000

## Scripts

- `npm run dev` — local app
- `npm run build` — production build
- `npm test` — vitest (credit constants / schema)

## Repository

https://github.com/Imanrahimlakhani/classmate-ai
