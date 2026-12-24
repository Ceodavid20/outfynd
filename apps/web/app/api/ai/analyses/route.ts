import { NextRequest } from "next/server";
import {
  actor,
  market,
  originGuard,
  rateLimit,
  errorResponse,
} from "../../../../lib/market";
import { enqueueAnalysis } from "../../../../../../packages/domain/src/ai-jobs";
import { modelsReady } from "../../../../../../packages/ai/src/config";
import { runAIQueue } from "../../../../lib/ai-runner";
import { DomainError } from "@outfynd/domain/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    {
      available: modelsReady(),
      provider: "local",
      setup: modelsReady()
        ? undefined
        : "Run npm run ai:setup once to download local model files.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(request: NextRequest) {
  try {
    originGuard(request);
    const m = market(),
      u = m.auth(actor(request), ["buyer", "creator"]);
    rateLimit("ai:" + u.id, 12);
    if (!modelsReady())
      throw new DomainError(
        "Local AI models are not installed yet. Run npm run ai:setup, or continue with manual tags.",
        503,
      );
    const raw = await request.text();
    if (raw.length > 6000)
      throw new DomainError("The photo-analysis request is too large.", 413);
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new DomainError("Choose a photo to analyse.");
    }
    const id = enqueueAnalysis(m, u, input);
    runAIQueue();
    return Response.json(
      { id },
      { status: 202, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
