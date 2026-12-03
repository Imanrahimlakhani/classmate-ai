# Google Cloud credits & service usage — ClassMate AI

**Buildathon:** DevFest Pakistan 2026 — Agents of Change (GDG Live Pakistan)  
**Google Cloud project ID:** `gdp-event-tcbkeb`  
**Project number:** `1054044149487`  
**Project display name:** Devfest buildathon  
**Billing account:** `billingAccounts/016156-B278E0-E1ADBD`  
**Billing account display name:** `GDP Event Credit: Devfest buildathon`  
**Billing enabled:** Yes  

This document is the submission-facing record of **which Google Cloud credits were used** and **what they were used for**. ClassMate AI is built to consume Google Cloud services end-to-end (not a localhost-only mock).

---

## 1. Proof of credits redemption

Credits were redeemed through the DevFest / GDG buildathon process onto this project’s linked billing account:

| Field | Value |
|---|---|
| Linked billing account name | **GDP Event Credit: Devfest buildathon** |
| Billing account ID | `016156-B278E0-E1ADBD` |
| Attached project | `gdp-event-tcbkeb` |
| Verification command | `gcloud billing projects describe gdp-event-tcbkeb` |

Screenshot tip for judges: Google Cloud Console → **Billing** → account **GDP Event Credit: Devfest buildathon** → linked project `gdp-event-tcbkeb`.

---

## 2. What Google Cloud is used for in ClassMate AI

| Google Cloud / Firebase service | API / product | How ClassMate AI uses it | Credit impact |
|---|---|---|---|
| **Gemini Enterprise Agent Platform (Vertex AI)** | `aiplatform.googleapis.com` | Core teaching agent via `@google/genai` with `vertexai: true`, model `gemini-3.5-flash`, location `global` | Gemini inference (primary AI spend) |
| **Firebase Authentication / Identity Toolkit** | `identitytoolkit.googleapis.com` | Student email/password signup & login | Auth (typically low / free tier) |
| **Cloud Firestore** | `firestore.googleapis.com` | Users, credits, lessons, video generation records, credit transactions | Database reads/writes |
| **Cloud Storage** | `storage.googleapis.com` | Bucket `gdp-event-tcbkeb-classmate-videos` for generated MP4 lessons | Storage + egress |
| **Cloud Text-to-Speech** | `texttospeech.googleapis.com` | Narration audio for whiteboard video lessons | TTS synthesis |
| **Cloud Run** | `run.googleapis.com` | Production deployment target for the Next.js app | Compute for hosting |
| **Cloud Build** | `cloudbuild.googleapis.com` | Container build for Cloud Run deploy | Build minutes |
| **Artifact Registry** | `artifactregistry.googleapis.com` | Store container images for Cloud Run | Image storage |
| **Cloud Logging / Monitoring** | `logging.googleapis.com`, `monitoring.googleapis.com` | Operational logs for the project | Ops (usually included / low) |

### Not used (intentionally)
- Non-Google paid LLM providers as the primary teacher
- Fake / simulated Gemini responses
- Local-only “demo mode” as a substitute for Vertex AI

---

## 3. Gemini / Agent Platform details (for demos)

- **Access path:** Vertex AI / Agent Platform (Google Cloud auth), **not** a standalone consumer AI Studio key as the production path
- **SDK:** `@google/genai`
- **Config:** `vertexai: true`, `project: gdp-event-tcbkeb`, `location: global`
- **Production model verified on this project:** `gemini-3.5-flash`
- **Agent behavior:** tool-calling teaching agent (calculator, symbolic math helper, arithmetic verification, lesson/video scene planning) with structured Zod-validated lesson JSON

Code references:
- `src/lib/gemini/client.ts`
- `src/lib/gemini/agent.ts`
- `src/lib/gemini/tools.ts`
- `src/app/api/lessons/route.ts`

---

## 4. Resources created on this project

| Resource | Identifier |
|---|---|
| Firestore database | `(default)` native, location `nam5` |
| Firebase web app | ClassMate AI (`1:1054044149487:web:c3531ae1928318b7c56d1a`) |
| GCS bucket | `gs://gdp-event-tcbkeb-classmate-videos` (us-central1) |
| Auth | Email/password enabled; localhost authorized for local demo |

---

## 5. How to show judges “credits were used”

1. **Billing account name** shows DevFest promotional credit: `GDP Event Credit: Devfest buildathon`.
2. Open **Billing → Reports** filtered to project `gdp-event-tcbkeb` and highlight SKUs such as:
   - Vertex AI / Gemini generateContent
   - Cloud Text-to-Speech
   - Cloud Storage
   - Cloud Run / Cloud Build (after deploy)
   - Firestore
3. Live demo: submit a question → written lesson (Vertex Gemini call) → optional video (TTS + Storage).
4. This repository + deployed Cloud Run URL (when published) as shippability proof.

### Useful commands

```bash
gcloud config get-value project
gcloud billing projects describe gdp-event-tcbkeb
gcloud billing accounts describe 016156-B278E0-E1ADBD
gcloud services list --enabled --project=gdp-event-tcbkeb
gcloud storage buckets describe gs://gdp-event-tcbkeb-classmate-videos
gcloud firestore databases list --project=gdp-event-tcbkeb
```

---

## 6. Honest scope note

ClassMate AI uses Google Cloud for **Gemini teaching**, **auth**, **database**, **TTS**, **video object storage**, and **Cloud Run deployment**. Application “credits” shown in the UI (1000 free / 5 per video) are **product credits inside Firestore**, separate from Google Cloud billing credits. Both matter for the demo: product credits gate video generation; Google Cloud credits pay for the underlying GCP APIs.
