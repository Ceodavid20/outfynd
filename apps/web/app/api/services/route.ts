import { NextRequest } from "next/server";
import {
  actor,
  currentPortal,
  errorResponse,
  market,
  originGuard,
  rateLimit,
} from "../../../lib/market";
import { DomainError } from "@outfynd/domain/server";
import { ServiceCoordinator } from "../../../../../packages/domain/src/services/coordinator";
import {
  serviceCommandSchema,
  serviceActionAllowed,
} from "../../../../../packages/domain/src/services/commands";
import {
  serviceEnvironment,
  serviceReadiness,
  ServiceError,
} from "../../../../../packages/domain/src/services/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const respond = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "no-store" } });
function failure(error: unknown) {
  return error instanceof ServiceError
    ? Response.json(
        {
          error:
            currentPortal() === "shopper" && error.status === 503
              ? "Payments are being set up. Your bag is safe; please try again later."
              : error.message,
        },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      )
    : errorResponse(error);
}

export function GET(request: NextRequest) {
  try {
    const m = market(),
      user = m.auth(actor(request));
    const services = serviceReadiness();
    if (currentPortal() === "shopper")
      return respond({
        payments: services.find((service) => service.name === "payments")!
          .available,
      });
    m.auth(user, ["vendor", "admin"]);
    const coordinator = new ServiceCoordinator(m);
    return respond({
      environment: serviceEnvironment(),
      services:
        user.role === "admin"
          ? services
          : services
              .filter((service) =>
                ["verification", "payouts"].includes(service.name),
              )
              .map((service) => ({
                ...service,
                missing: [],
                detail: service.available
                  ? "Ready for provider testing."
                  : "Provider testing is being set up.",
              })),
      operations: coordinator.list(user),
      destinations: coordinator.destinations(user),
    });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    originGuard(request);
    const m = market(),
      user = m.auth(actor(request));
    rateLimit("external-service:" + user.id, 30);
    const raw = await request.text();
    if (raw.length > 16000)
      throw new DomainError("Service request is too large.", 413);
    let input: unknown;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new DomainError("Check the service request fields.");
    }
    const parsed = serviceCommandSchema.safeParse(input);
    if (!parsed.success)
      throw new DomainError("Check the service request fields.");
    const command = parsed.data;
    if (!serviceActionAllowed(currentPortal(), command.action))
      throw new DomainError(
        "This service action is unavailable on this website.",
        403,
      );
    const c = new ServiceCoordinator(m);
    switch (command.action) {
      case "startPayment":
        return respond(await c.startPayment(user, command.orderId));
      case "checkPayment":
        return respond(await c.checkPayment(user, command.orderId));
      case "startVerification":
        return respond(await c.startVerification(user, command.consent));
      case "checkVerification":
        return respond(await c.checkVerification(user, command.operationId));
      case "setDestination":
        return respond(
          await c.setDestination(
            user,
            command.accountNumber,
            command.bankCode,
            command.consent,
          ),
        );
      case "approveDestination":
        return respond(c.approveDestination(user, command.ownerId));
      case "startPayout":
        return respond(await c.startPayout(user, command.payoutId));
      case "checkPayout":
        return respond(await c.checkPayout(user, command.operationId));
      case "testMessage":
        return respond(await c.testMessage(user, command.channel, command.key));
      case "quoteShipment":
        return respond(
          await c.quoteShipment(user, command.packageId, command, command.key),
        );
      case "bookShipment":
        return respond(
          await c.bookShipment(
            user,
            command.quoteId,
            command.serviceCode,
            command.courierId,
            command.expectedAmount,
          ),
        );
    }
  } catch (error) {
    return failure(error);
  }
}
