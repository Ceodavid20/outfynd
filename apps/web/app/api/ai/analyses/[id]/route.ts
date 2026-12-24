import { NextRequest } from "next/server";
import { actor, market, errorResponse } from "../../../../../lib/market";
import { readAnalysis } from "../../../../../../../packages/domain/src/ai-jobs";
import { runAIQueue } from "../../../../../lib/ai-runner";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const m = market(),
      u = m.auth(actor(request), ["buyer", "creator"]),
      { id } = await params;
    const result = readAnalysis(m, u, id);
    runAIQueue();
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
