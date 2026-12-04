import { NextResponse } from "next/server";
import {
  FALLBACK_MODELS,
  probeModels,
  resetAiClient,
  resolveLocation,
  resolveProject,
} from "@/lib/ai/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * GET /api/ai/health
 * Probes each model in the fallback chain with a tiny prompt.
 * Public for demo debugging (no secrets returned).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const location = url.searchParams.get("location") || resolveLocation();
  const modelsParam = url.searchParams.get("models");
  const models = modelsParam
    ? modelsParam.split(",").map((m) => m.trim()).filter(Boolean)
    : [
        process.env.GEMINI_MODEL || "",
        process.env.GEMINI_FAST_MODEL || "",
        ...FALLBACK_MODELS,
      ].filter(Boolean);

  resetAiClient();

  try {
    const report = await probeModels({
      models: [...new Set(models)],
      location,
    });

    return NextResponse.json({
      ok: Boolean(report.workingModel),
      recommended: report.workingModel,
      setEnvHint: report.workingModel
        ? {
            GEMINI_MODEL: report.workingModel,
            GEMINI_FAST_MODEL: report.workingModel,
            GOOGLE_CLOUD_LOCATION: report.location,
          }
        : null,
      project: report.project || resolveProject(),
      location: report.location,
      mode: report.mode,
      results: report.results,
      tip: report.workingModel
        ? `Working model: ${report.workingModel}. Set GEMINI_MODEL=${report.workingModel} and restart.`
        : "No model responded. Enable Vertex AI API, grant roles/aiplatform.user, or set GEMINI_API_KEY.",
    });
  } catch (err) {
    console.error("[ai] health route failed", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Health probe failed",
        project: resolveProject(),
        location,
      },
      { status: 500 },
    );
  }
}
