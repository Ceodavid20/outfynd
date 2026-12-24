import { NextRequest } from "next/server";
import {
  actor,
  market,
  errorResponse,
  currentPortal,
} from "../../../lib/market";
import { portalBootstrap } from "../../../../../packages/domain/src/portals";
import {
  serviceReadiness,
  paymentProvider,
} from "../../../../../packages/domain/src/services/config";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(request: NextRequest) {
  try {
    const data = portalBootstrap(market(), actor(request), currentPortal());
    try {
      data.serviceFlags = {
        paymentProvider: paymentProvider(),
        payments: serviceReadiness().find(
          (service) => service.name === "payments",
        )!.available,
      };
    } catch {
      data.serviceFlags = { payments: false };
    }
    return Response.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
