import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  requireService,
  serviceOrigin,
  ServiceError,
  type ServiceConfig,
  type ServiceName,
  paymentProvider,
  type PaymentProvider,
} from "./config";
import { OPayPayments } from "./opay";

export type ServiceFetch = (
  url: string,
  init: RequestInit,
) => Promise<Response>;
const id = z.string().min(1).max(256);
const kobo = z.number().int().positive().max(1_000_000_000_000);
const paystackEnvelope = <T extends z.ZodType>(data: T) =>
  z.object({ status: z.literal(true), data });
const payment = z.object({
  id: z.union([id, z.number().int().positive()]),
  reference: id,
  status: id,
  amount: kobo,
  currency: z.literal("NGN"),
  domain: z.literal("test"),
});
const transfer = z.object({
  reference: id,
  status: id,
  amount: kobo,
  currency: z.literal("NGN"),
  domain: z.literal("test"),
  transfer_code: id,
  recipient: z.union([z.number(), z.object({ recipient_code: id })]).optional(),
});

export function verifiedSignature(
  body: string,
  signature: string | null,
  secret: string,
  algorithm: "sha256" | "sha512",
) {
  if (
    !secret ||
    !signature ||
    !new RegExp(`^[a-fA-F0-9]{${algorithm === "sha512" ? 128 : 64}}$`).test(
      signature,
    )
  )
    return false;
  const expected = createHmac(algorithm, secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export class Providers {
  constructor(
    public config: ServiceConfig = process.env,
    private fetcher: ServiceFetch = fetch,
  ) {}

  private async request<T extends z.ZodType>(
    service: ServiceName,
    url: string,
    schema: T,
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<z.infer<T>> {
    requireService(
      service,
      service === "payments"
        ? { ...this.config, OUTFYND_PAYMENT_PROVIDER: "paystack" }
        : this.config,
    );
    const headers: Record<string, string> = {
      Accept: "application/json",
      ...extraHeaders,
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (service === "payments" || service === "payouts")
      headers.Authorization = "Bearer " + this.config.PAYSTACK_SECRET_KEY;
    if (service === "verification") {
      headers.Authorization = this.config.DOJAH_SECRET_KEY!;
      headers.AppId = this.config.DOJAH_APP_ID!;
    }
    if (service === "email")
      headers.Authorization = "Bearer " + this.config.RESEND_API_KEY;
    if (service === "delivery")
      headers.Authorization = "Bearer " + this.config.SHIPBUBBLE_API_KEY;
    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: body === undefined ? "GET" : "POST",
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceError(
        "The provider response was interrupted. Check the saved operation before trying again.",
        502,
        true,
      );
    }
    if (!response.ok)
      throw new ServiceError(
        `The ${service} provider could not accept this request (HTTP ${response.status}).`,
        502,
        response.status >= 500 || response.status === 429,
      );
    try {
      return schema.parse(await response.json());
    } catch {
      throw new ServiceError(
        `The ${service} provider returned an unexpected response. The operation needs review.`,
        502,
        true,
      );
    }
  }

  async initializePayment(
    input: {
      reference: string;
      amount: number;
      email: string;
      orderId: string;
      expiresInMinutes?: number;
    },
    provider: PaymentProvider = paymentProvider(this.config),
  ) {
    if (provider === "opay")
      return new OPayPayments(this.config, this.fetcher).initialize(input);
    z.object({
      reference: id,
      amount: kobo,
      email: z.email(),
      orderId: id,
    }).parse(input);
    const result = await this.request(
      "payments",
      "https://api.paystack.co/transaction/initialize",
      paystackEnvelope(
        z.object({
          reference: id,
          authorization_url: z.url(),
          access_code: id,
        }),
      ),
      {
        reference: input.reference,
        amount: input.amount,
        currency: "NGN",
        email: input.email,
        callback_url: `${serviceOrigin(this.config)}/orders/${encodeURIComponent(input.orderId)}?payment_return=1`,
        metadata: { outfynd_order_id: input.orderId },
      },
    );
    const destination = new URL(result.data.authorization_url);
    if (
      destination.protocol !== "https:" ||
      destination.port ||
      destination.hostname !== "checkout.paystack.com" ||
      destination.username ||
      destination.password ||
      result.data.reference !== input.reference
    )
      throw new ServiceError(
        "The payment provider returned an invalid checkout destination.",
        502,
        true,
      );
    return { reference: result.data.reference, url: destination.href };
  }

  async verifyPayment(
    reference: string,
    provider: PaymentProvider = paymentProvider(this.config),
  ) {
    if (provider === "opay")
      return new OPayPayments(this.config, this.fetcher).verify(reference);
    return (
      await this.request(
        "payments",
        "https://api.paystack.co/transaction/verify/" +
          encodeURIComponent(reference),
        paystackEnvelope(payment),
      )
    ).data;
  }

  async createRecipient(accountNumber: string, bankCode: string) {
    z.string()
      .regex(/^\d{10}$/)
      .parse(accountNumber);
    z.string()
      .regex(/^\d{3,6}$/)
      .parse(bankCode);
    const query = new URLSearchParams({
      account_number: accountNumber,
      bank_code: bankCode,
    });
    const resolved = await this.request(
      "payouts",
      "https://api.paystack.co/bank/resolve?" + query,
      paystackEnvelope(
        z.object({ account_number: z.string(), account_name: id }),
      ),
    );
    if (resolved.data.account_number !== accountNumber)
      throw new ServiceError("The resolved payout account did not match.", 502);
    const result = await this.request(
      "payouts",
      "https://api.paystack.co/transferrecipient",
      paystackEnvelope(
        z.object({
          recipient_code: id,
          active: z.literal(true),
          domain: z.literal("test"),
          details: z.object({
            account_number: z.string(),
            bank_code: id,
            account_name: id.nullable().optional(),
          }),
        }),
      ),
      {
        type: "nuban",
        name: resolved.data.account_name,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: "NGN",
      },
    );
    if (
      result.data.details.account_number !== accountNumber ||
      result.data.details.bank_code !== bankCode
    )
      throw new ServiceError(
        "The payout recipient did not match the reviewed account.",
        502,
        true,
      );
    return {
      code: result.data.recipient_code,
      name: resolved.data.account_name,
      last4: accountNumber.slice(-4),
      bankCode,
    };
  }

  async transfer(input: {
    reference: string;
    amount: number;
    recipient: string;
  }) {
    z.object({
      reference: z.string().regex(/^[a-z0-9_-]{16,50}$/),
      amount: kobo,
      recipient: id,
    }).parse(input);
    return (
      await this.request(
        "payouts",
        "https://api.paystack.co/transfer",
        paystackEnvelope(transfer),
        {
          source: "balance",
          amount: input.amount,
          recipient: input.recipient,
          reference: input.reference,
          currency: "NGN",
          reason: "Outfynd seller settlement",
        },
      )
    ).data;
  }

  async verifyTransfer(reference: string) {
    return (
      await this.request(
        "payouts",
        "https://api.paystack.co/transfer/verify/" +
          encodeURIComponent(reference),
        paystackEnvelope(transfer),
      )
    ).data;
  }

  async startVerification(reference: string, ownerId: string) {
    const result = await this.request(
      "verification",
      "https://sandbox.dojah.io/api/v1/kyc/verification/initiate",
      z.object({ entity: z.object({ ucode: id, reference_id: id }) }),
      {
        type: "photo_id_with_selfie",
        reference_id: reference,
        metadata: { outfynd_seller_id: ownerId },
      },
    );
    return {
      reference: result.entity.reference_id,
      url:
        "https://identity.dojah.io/verify/" +
        encodeURIComponent(result.entity.ucode),
    };
  }

  async verifyIdentity(reference: string) {
    const check = z.object({ status: z.boolean() });
    const result = await this.request(
      "verification",
      "https://sandbox.dojah.io/api/v1/kyc/verification?" +
        new URLSearchParams({ reference_id: reference }),
      z.object({
        reference_id: id,
        verification_status: z.enum([
          "Ongoing",
          "Pending",
          "Completed",
          "Failed",
          "Abandoned",
        ]),
        data: z
          .object({ id: check.optional(), selfie: check.optional() })
          .optional(),
      }),
    );
    if (result.reference_id !== reference)
      throw new ServiceError("The identity reference did not match.", 502);
    return {
      reference,
      status: result.verification_status,
      passed:
        result.verification_status === "Completed" &&
        result.data?.id?.status === true &&
        result.data?.selfie?.status === true,
    };
  }

  async sendEmail(input: {
    to: string;
    subject: string;
    text: string;
    key: string;
  }) {
    z.object({
      to: z.email(),
      subject: z.string().min(1).max(200),
      text: z.string().min(1).max(16000),
      key: id,
    }).parse(input);
    const allowed = this.config.OUTFYND_TEST_EMAIL_TO || "delivered@resend.dev";
    if (input.to.toLowerCase() !== allowed.toLowerCase())
      throw new ServiceError(
        "Provider testing can email only the configured test recipient.",
        403,
      );
    const result = await this.request(
      "email",
      "https://api.resend.com/emails",
      z.object({ id }),
      {
        from: this.config.OUTFYND_EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        text: input.text,
      },
      { "Idempotency-Key": input.key },
    );
    return { reference: result.id, status: "accepted" as const };
  }

  async sendSMS(input: { to: string; text: string }) {
    z.object({
      to: z.string().regex(/^\+?[1-9]\d{7,14}$/),
      text: z.string().min(1).max(480),
    }).parse(input);
    if (
      input.to.replace(/^\+/, "") !==
      this.config.OUTFYND_TEST_SMS_TO?.replace(/^\+/, "")
    )
      throw new ServiceError(
        "Provider testing can text only the configured test recipient.",
        403,
      );
    let base: URL;
    try {
      base = new URL(this.config.TERMII_BASE_URL || "");
    } catch {
      throw new ServiceError(
        "Set the Termii API base URL from your dashboard.",
      );
    }
    if (
      base.protocol !== "https:" ||
      !base.hostname.endsWith(".termii.com") ||
      base.username ||
      base.password ||
      base.port ||
      base.pathname !== "/" ||
      base.search ||
      base.hash
    )
      throw new ServiceError(
        "The SMS API base must be an HTTPS Termii origin.",
      );
    const result = await this.request(
      "sms",
      base.origin + "/api/sms/send",
      z.object({ code: z.literal("ok"), message_id: id }),
      {
        api_key: this.config.TERMII_API_KEY,
        to: input.to.replace(/^\+/, ""),
        from: this.config.TERMII_SENDER_ID,
        sms: input.text,
        type: "plain",
        channel: "dnd",
      },
    );
    return { reference: result.message_id, status: "accepted" as const };
  }

  async quoteDelivery(input: ShippingInput) {
    shippingInputSchema.parse(input);
    const courier = z.object({
      courier_id: z.union([z.string(), z.number()]),
      courier_name: id,
      service_code: id,
      total: z.number().nonnegative(),
      rate_card_amount: z.number().nonnegative(),
      currency: z.literal("NGN"),
      rate_card_currency: z.literal("NGN"),
      service_type: z.string(),
      delivery_eta: z.string().optional(),
    });
    const result = await this.request(
      "delivery",
      "https://api.shipbubble.com/v1/shipping/fetch_rates",
      z.object({
        status: z.literal("success"),
        data: z.object({
          request_token: id,
          couriers: z.array(courier).max(100),
        }),
      }),
      {
        sender_address_code: input.senderAddressCode,
        reciever_address_code: input.receiverAddressCode,
        pickup_date: input.pickupDate,
        category_id: input.categoryId,
        package_items: input.items.map((item) => ({
          name: item.name,
          description: item.name,
          unit_weight: item.weightKg,
          unit_amount: `${Math.floor(item.unitAmount / 100)}.${String(item.unitAmount % 100).padStart(2, "0")}`,
          quantity: item.quantity,
        })),
        package_dimension: input.dimensions,
        service_type: "pickup",
      },
    );
    return {
      token: result.data.request_token,
      rates: result.data.couriers
        .filter((rate) => rate.service_type === "pickup")
        .map((rate) => ({
          courierId: String(rate.courier_id),
          courier: rate.courier_name,
          serviceCode: rate.service_code,
          amount: nairaToKobo(rate.rate_card_amount),
          walletAmount: nairaToKobo(rate.total),
          eta: rate.delivery_eta || "Provided by the courier",
        })),
    };
  }

  async bookDelivery(input: {
    token: string;
    serviceCode: string;
    courierId: string;
  }) {
    const result = await this.request(
      "delivery",
      "https://api.shipbubble.com/v1/shipping/labels",
      z.object({
        status: z.literal("success"),
        data: z.object({
          order_id: id,
          status: id,
          tracking_url: z.url().optional(),
        }),
      }),
      {
        request_token: input.token,
        service_code: input.serviceCode,
        courier_id: input.courierId,
        is_cod_label: false,
      },
    );
    return { reference: result.data.order_id, status: result.data.status };
  }
}

function nairaToKobo(value: number) {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!parts)
    throw new ServiceError(
      "The delivery price has unsupported precision.",
      502,
      true,
    );
  const exact =
    BigInt(parts[1]) * 100n + BigInt((parts[2] || "").padEnd(2, "0"));
  const amount = Number(exact);
  if (!Number.isSafeInteger(amount))
    throw new ServiceError(
      "The delivery price has unsupported precision.",
      502,
      true,
    );
  return amount;
}

export const shippingInputSchema = z.object({
  senderAddressCode: z.number().int().positive(),
  receiverAddressCode: z.number().int().positive(),
  categoryId: z.number().int().positive(),
  pickupDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dimensions: z.object({
    length: z.number().positive().max(300),
    width: z.number().positive().max(300),
    height: z.number().positive().max(300),
  }),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        weightKg: z.number().positive().max(1000),
        unitAmount: kobo,
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1)
    .max(50),
});
export type ShippingInput = z.infer<typeof shippingInputSchema>;
