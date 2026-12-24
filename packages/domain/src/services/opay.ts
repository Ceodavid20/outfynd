import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  requireService,
  serviceOrigin,
  ServiceError,
  type ServiceConfig,
} from "./config";
import type { ServiceFetch } from "./providers";

const id = z.string().min(1).max(128);
const amount = z.object({
  total: z.number().int().positive().max(1e12),
  currency: z.literal("NGN"),
});
const payment = z.object({
  reference: id,
  orderNo: id,
  status: z.enum(["INITIAL", "PENDING", "SUCCESS", "FAIL", "CLOSE"]),
  amount,
  isVoided: z.boolean().optional(),
});
const envelope = <T extends z.ZodType>(data: T) =>
  z.object({ code: z.literal("00000"), data });
const base = "https://testapi.opaycheckout.com/api/v1/international/cashier";

export const opayCallbackSchema = z.object({
  type: z.literal("transaction-status"),
  sha512: z.string().regex(/^[a-fA-F0-9]{128}$/),
  payload: z.object({
    reference: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
    amount: z.string().regex(/^\d{1,15}$/),
    currency: z.literal("NGN"),
    status: z.enum(["INITIAL", "PENDING", "SUCCESS", "FAIL", "CLOSE"]),
    refunded: z.boolean(),
    timestamp: z.string().min(1).max(64),
    token: z.string().max(128).nullable().optional(),
    transactionId: id,
  }),
});
export type OPayCallback = z.infer<typeof opayCallbackSchema>;

export function verifiedOPayCallback(
  event: unknown,
  secret: string,
): event is OPayCallback {
  const parsed = opayCallbackSchema.safeParse(event);
  if (!parsed.success || !secret) return false;
  const { payload: p, sha512 } = parsed.data;
  // OPay's documented callback format is distinct from its API-request JSON signing.
  const signed = `{Amount:${JSON.stringify(p.amount)},Currency:${JSON.stringify(p.currency)},Reference:${JSON.stringify(p.reference)},Refunded:${p.refunded ? "t" : "f"},Status:${JSON.stringify(p.status)},Timestamp:${JSON.stringify(p.timestamp)},Token:${JSON.stringify(p.token || "")},TransactionID:${JSON.stringify(p.transactionId)}}`;
  const expected = createHmac("sha3-512", secret).update(signed).digest();
  return timingSafeEqual(expected, Buffer.from(sha512, "hex"));
}

export class OPayPayments {
  constructor(
    private config: ServiceConfig,
    private fetcher: ServiceFetch = fetch,
  ) {}

  private async request<T extends z.ZodType>(
    path: "create" | "status",
    body: Record<string, unknown>,
    schema: T,
  ): Promise<z.infer<T>> {
    requireService("payments", {
      ...this.config,
      OUTFYND_PAYMENT_PROVIDER: "opay",
    });
    if (!/^\d{1,32}$/.test(this.config.OPAY_MERCHANT_ID || ""))
      throw new ServiceError(
        "Configure the OPay merchant ID supplied with your test credentials.",
      );
    const serialized = JSON.stringify(body);
    const authorization =
      path === "create"
        ? this.config.OPAY_PUBLIC_KEY!
        : createHmac("sha512", this.config.OPAY_SECRET_KEY!)
            .update(serialized)
            .digest("hex");
    let response: Response;
    try {
      response = await this.fetcher(base + "/" + path, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: "Bearer " + authorization,
          MerchantId: this.config.OPAY_MERCHANT_ID!,
        },
        body: serialized,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceError(
        "The OPay response was interrupted. Check the saved payment before trying again.",
        502,
        true,
      );
    }
    if (!response.ok)
      throw new ServiceError(
        `OPay could not accept this request (HTTP ${response.status}).`,
        502,
        response.status >= 500 || response.status === 429,
      );
    let value: unknown;
    try {
      value = await response.json();
    } catch {
      throw new ServiceError(
        "OPay returned an unreadable response. Reconcile the saved payment.",
        502,
        true,
      );
    }
    const result = schema.safeParse(value);
    if (!result.success) {
      const code = z
        .object({ code: z.string().regex(/^\d{5}$/) })
        .safeParse(value);
      throw new ServiceError(
        "OPay could not confirm this request" +
          (code.success ? ` (code ${code.data.code})` : "") +
          ". Check the saved payment before retrying.",
        502,
        !code.success ||
          code.data.code === "00000" ||
          ["02004", "50003"].includes(code.data.code),
      );
    }
    return result.data;
  }

  async initialize(input: {
    reference: string;
    amount: number;
    email: string;
    orderId: string;
    expiresInMinutes?: number;
  }) {
    z.object({
      reference: id,
      amount: amount.shape.total,
      email: z.email(),
      orderId: id,
      expiresInMinutes: z.number().int().min(1).max(30).optional(),
    }).parse(input);
    const origin = serviceOrigin(this.config);
    const callbackOrigin = this.config.OPAY_CALLBACK_ORIGIN
      ? serviceOrigin({
          ...this.config,
          OUTFYND_ORIGIN: this.config.OPAY_CALLBACK_ORIGIN,
        })
      : origin;
    if (new URL(callbackOrigin).protocol !== "https:")
      throw new ServiceError(
        "Set OPAY_CALLBACK_ORIGIN to your public HTTPS callback origin before testing OPay checkout.",
      );
    const returnUrl = `${origin}/orders/${encodeURIComponent(input.orderId)}`;
    const result = await this.request(
      "create",
      {
        amount: { currency: "NGN", total: input.amount },
        callbackUrl: callbackOrigin + "/api/webhooks/opay",
        cancelUrl: returnUrl + "?payment_cancelled=1",
        country: "NG",
        customerVisitSource: "BROWSER",
        evokeOpay: false,
        expireAt: input.expiresInMinutes || 10,
        product: {
          name: "Outfynd order",
          description:
            "Confirmed clothing and delivery for order " + input.orderId,
        },
        reference: input.reference,
        returnUrl: returnUrl + "?payment_return=1",
        userInfo: { userEmail: input.email },
      },
      envelope(payment.extend({ cashierUrl: z.url() })),
    );
    const destination = new URL(result.data.cashierUrl);
    if (
      destination.protocol !== "https:" ||
      destination.hostname !== "sandboxcashier.opaycheckout.com" ||
      destination.port ||
      destination.username ||
      destination.password ||
      result.data.reference !== input.reference ||
      result.data.amount.total !== input.amount ||
      result.data.isVoided
    )
      throw new ServiceError(
        "OPay returned a checkout destination or payment that does not match this test order.",
        502,
        true,
      );
    return {
      reference: result.data.reference,
      url: destination.href,
      providerOrderId: result.data.orderNo,
    };
  }

  async verify(reference: string) {
    id.parse(reference);
    // Construct in documented sorted-key order; sign exactly the bytes sent.
    const result = await this.request(
      "status",
      { country: "NG", reference },
      envelope(payment),
    );
    return {
      id: result.data.orderNo,
      reference: result.data.reference,
      amount: result.data.amount.total,
      currency: "NGN" as const,
      domain: "test" as const,
      status: result.data.isVoided
        ? "reversed"
        : (
            {
              INITIAL: "pending",
              PENDING: "pending",
              SUCCESS: "success",
              FAIL: "failed",
              CLOSE: "closed",
            } as const
          )[result.data.status],
    };
  }
}
