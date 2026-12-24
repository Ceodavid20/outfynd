import { NextRequest } from "next/server";
import {
  actor,
  market,
  errorResponse,
  currentPortal,
} from "../../../lib/market";
import { portalBootstrap } from "../../../../../packages/domain/src/portals";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  try {
    return Response.json(
      portalBootstrap(market(), actor(request), currentPortal()),
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
