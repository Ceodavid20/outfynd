import { after, type NextRequest } from "next/server";
import { market } from "../../../../lib/market";
import { ServiceCoordinator } from "../../../../../../packages/domain/src/services/coordinator";
import {
  Providers,
  verifiedSignature,
} from "../../../../../../packages/domain/src/services/providers";
import { serviceEnvironment } from "../../../../../../packages/domain/src/services/config";
import { verifiedOPayCallback } from "../../../../../../packages/domain/src/services/opay";

export const runtime = "nodejs";
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  if (!["paystack", "dojah", "opay"].includes(provider))
    return new Response(null, { status: 404 });
  if (serviceEnvironment() !== "test")
    return Response.json(
      { error: "Provider webhooks are not configured." },
      { status: 503 },
    );
  if (Number(request.headers.get("content-length")) > 128000)
    return new Response(null, { status: 413 });
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 128000)
    return new Response(null, { status: 413 });
  let event: unknown;
  if (provider === "opay") {
    if (process.env.OPAY_TEST_KEYS_CONFIRMED !== "true")
      return Response.json(
        { error: "OPay test callbacks are not configured." },
        { status: 503 },
      );
    try {
      event = JSON.parse(raw);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (!verifiedOPayCallback(event, process.env.OPAY_SECRET_KEY || ""))
      return Response.json(
        { error: "Invalid webhook signature." },
        { status: 401 },
      );
    const p = event.payload;
    event = {
      event: p.refunded ? "payment.refunded" : "transaction-status",
      data: {
        reference: p.reference,
        id: `${p.transactionId}:${p.status}:${p.refunded ? "refund" : "payment"}`,
      },
    };
  } else {
    const signature = request.headers.get(
      provider === "paystack" ? "x-paystack-signature" : "x-dojah-signature",
    );
    const secret =
      provider === "paystack"
        ? process.env.PAYSTACK_SECRET_KEY
        : process.env.DOJAH_WEBHOOK_SECRET;
    if (
      !verifiedSignature(
        raw,
        signature,
        secret || "",
        provider === "paystack" ? "sha512" : "sha256",
      )
    )
      return Response.json(
        { error: "Invalid webhook signature." },
        { status: 401 },
      );
    try {
      event = JSON.parse(raw);
    } catch {
      return new Response(null, { status: 400 });
    }
  }
  try {
    const coordinator = new ServiceCoordinator(market(), new Providers());
    coordinator.enqueueEvent(provider as "paystack" | "dojah" | "opay", event);
    after(async () => {
      await new ServiceCoordinator(market()).processEvents();
    });
    return Response.json({ received: true });
  } catch {
    return Response.json(
      { error: "The event could not be saved. Retry delivery." },
      { status: 503 },
    );
  }
}
