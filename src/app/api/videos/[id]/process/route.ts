import { NextResponse } from "next/server";
import { runVisualGeneration } from "@/lib/visual/runVisualGeneration";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Worker / manual kick — same in-process runner as generate's after(). */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const secret = request.headers.get("x-worker-secret");
  const expected = process.env.VIDEO_WORKER_SECRET || "dev-secret";
  if (secret !== expected) {
    return NextResponse.json({ error: "Unauthorized worker." }, { status: 401 });
  }

  const { id: generationId } = await context.params;
  console.info(`[visual] process route jobId=${generationId}`);
  const result = await runVisualGeneration(generationId);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Visual generation failed.", status: result.status },
      { status: 500 },
    );
  }
  return NextResponse.json({ ok: true, status: result.status });
}
