import { NextRequest } from "next/server";
import { actor, market, errorResponse } from "../../../lib/market";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  try {
    return Response.json(market().bootstrap(actor(request)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
