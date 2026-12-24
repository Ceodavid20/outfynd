import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { json, parse } from "../database";
import { Marketplace, DomainError } from "../service";
import type { Payout, User } from "../index";
import {
  Providers,
  shippingInputSchema,
  type ShippingInput,
} from "./providers";
import {
  requireService,
  serviceEnvironment,
  ServiceError,
  paymentProvider,
  type PaymentProvider,
} from "./config";

type Kind =
  | "payment"
  | "payout"
  | "verification"
  | "email"
  | "sms"
  | "quote"
  | "shipment";
type Operation = {
  id: string;
  owner_id: string;
  kind: Kind;
  subject_id: string;
  environment: "test" | "live";
  idempotency_key: string;
  fingerprint: string;
  status:
    | "prepared"
    | "running"
    | "pending"
    | "accepted"
    | "succeeded"
    | "failed"
    | "review";
  reference: string | null;
  data: string;
  error: string | null;
  created_at: string;
  updated_at: string;
  payment_provider: PaymentProvider | null;
};
type Destination = {
  owner_id: string;
  environment: string;
  recipient_code: string;
  account_name: string;
  bank_code: string;
  last4: string;
  status: "review" | "approved";
};
const now = () => new Date().toISOString();
const operationId = () => "of-" + randomUUID();
const safeId = z.string().min(1).max(128);

export class ServiceCoordinator {
  constructor(
    public market: Marketplace,
    public providers = new Providers(),
  ) {}

  private environment() {
    const value = serviceEnvironment(this.providers.config);
    if (value === "off")
      throw new ServiceError("External services are switched off.");
    if (value !== "test")
      throw new ServiceError(
        "Production service activation remains blocked. Configure provider testing first.",
      );
    return value;
  }

  private operation(id: string) {
    const op = this.market.store.get<Operation>(
      "SELECT * FROM service_operations WHERE id=?",
      id,
    );
    if (!op) throw new DomainError("Service operation not found.", 404);
    return op;
  }

  private ownOperation(user: User, id: string, kind?: Kind) {
    const op = this.operation(id);
    if (op.owner_id !== user.id || (kind && op.kind !== kind))
      throw new DomainError("Service operation not found.", 404);
    if (op.environment !== this.environment())
      throw new DomainError(
        "This operation belongs to a different provider environment.",
        409,
      );
    return op;
  }

  private prepare(
    user: User,
    kind: Kind,
    subject: string,
    key: string,
    data: unknown,
    provider: PaymentProvider | null = null,
  ) {
    const environment = this.environment();
    safeId.parse(key);
    const fingerprint = createHash("sha256").update(json(data)).digest("hex");
    return this.market.store.tx(() => {
      const existing = this.market.store.get<Operation>(
        "SELECT * FROM service_operations WHERE owner_id=? AND kind=? AND environment=? AND idempotency_key=?",
        user.id,
        kind,
        environment,
        key,
      );
      if (existing) {
        if (
          existing.fingerprint !== fingerprint ||
          existing.subject_id !== subject
        )
          throw new DomainError(
            "This service request was already used with different details.",
            409,
          );
        return existing;
      }
      const id = operationId();
      this.market.store.run(
        "INSERT INTO service_operations(id,owner_id,kind,subject_id,environment,idempotency_key,fingerprint,status,reference,data,error,created_at,updated_at,payment_provider) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        id,
        user.id,
        kind,
        subject,
        environment,
        key,
        fingerprint,
        "prepared",
        null,
        json(data),
        null,
        now(),
        now(),
        provider,
      );
      return this.operation(id);
    });
  }

  private update(
    op: Operation,
    status: Operation["status"],
    data: unknown,
    reference = op.reference,
    error: string | null = null,
    allowCompletedReview = false,
  ) {
    this.market.store.run(
      "UPDATE service_operations SET status=?,data=?,reference=?,error=?,updated_at=? WHERE id=? AND (status!='succeeded' OR (?=1 AND ?='review'))",
      status,
      json(data),
      reference,
      error,
      now(),
      op.id,
      allowCompletedReview ? 1 : 0,
      status,
    );
    return this.operation(op.id);
  }

  private async perform(
    op: Operation,
    work: () => Promise<{
      data: unknown;
      reference?: string;
      status?: Operation["status"];
    }>,
  ) {
    if (!["prepared", "failed"].includes(op.status)) return op;
    const claimed = this.market.store.run(
      "UPDATE service_operations SET status='running',updated_at=? WHERE id=? AND status IN ('prepared','failed')",
      now(),
      op.id,
    );
    if (claimed.changes !== 1) return this.operation(op.id);
    try {
      const result = await work();
      const latest = this.operation(op.id);
      if (latest.status === "succeeded") return latest;
      return this.update(
        op,
        result.status || "pending",
        result.data,
        result.reference || op.reference,
      );
    } catch (error) {
      const latest = this.operation(op.id);
      if (latest.status === "succeeded") return latest;
      const serviceError =
        error instanceof ServiceError
          ? error
          : new ServiceError(
              "The service operation needs review before retrying.",
              502,
              true,
            );
      this.update(
        op,
        serviceError.ambiguous ? "review" : "failed",
        parse(op.data),
        op.reference || op.id,
        serviceError.message,
      );
      throw serviceError;
    }
  }

  publicOperation(op: Operation) {
    return {
      id: op.id,
      kind: op.kind,
      subjectId: op.subject_id,
      environment: op.environment,
      status: op.status,
      error: op.error,
      createdAt: op.created_at,
      updatedAt: op.updated_at,
      ...(op.payment_provider ? { provider: op.payment_provider } : {}),
    };
  }

  list(user: User) {
    this.market.auth(user, ["vendor", "admin"]);
    return this.market.store
      .all<Operation>(
        "SELECT * FROM service_operations" +
          (user.role === "admin" ? "" : " WHERE owner_id=?") +
          " ORDER BY created_at DESC LIMIT 50",
        ...(user.role === "admin" ? [] : [user.id]),
      )
      .map((op) => this.publicOperation(op));
  }

  async startPayment(user: User, orderId: string) {
    this.market.auth(user, ["buyer", "creator"]);
    const order = this.market.order(orderId);
    if (order.buyerId !== user.id)
      throw new DomainError("Order not found.", 404);
    if (
      (order.country || "NG") !== "NG" ||
      (order.billing?.currency || order.currency || "NGN") !== "NGN" ||
      (order.billing && order.billing.total !== order.total)
    )
      throw new DomainError(
        "No configured payment provider supports this order's country and billing currency yet.",
        409,
      );
    const existing = this.market.store.get<Operation>(
      "SELECT * FROM service_operations WHERE kind='payment' AND subject_id=? AND environment=?",
      order.id,
      this.environment(),
    );
    const provider =
      existing?.payment_provider || paymentProvider(this.providers.config);
    requireService("payments", {
      ...this.providers.config,
      OUTFYND_PAYMENT_PROVIDER: provider,
    });
    if (
      !["awaiting_payment", "payment_failed", "payment_pending"].includes(
        order.status,
      ) ||
      order.reservationUntil <= this.market.now()
    )
      throw new DomainError(
        "This reservation is unavailable. Review the bag again.",
        409,
      );
    const email = this.market.store.get<{ email: string }>(
      "SELECT email FROM users WHERE id=?",
      user.id,
    )!.email;
    const op = this.prepare(
      user,
      "payment",
      order.id,
      order.id,
      {
        amount: order.total,
        currency: "NGN",
        orderId: order.id,
        ...(provider === "opay"
          ? { merchantId: this.providers.config.OPAY_MERCHANT_ID }
          : {}),
      },
      provider,
    );
    const result = await this.perform(op, async () => {
      const payment = await this.providers.initializePayment(
        {
          reference: op.id,
          amount: order.total,
          email,
          orderId: order.id,
          expiresInMinutes: Math.max(
            1,
            Math.min(
              30,
              Math.floor(
                (Date.parse(order.reservationUntil) -
                  Date.parse(this.market.now())) /
                  60000,
              ),
            ),
          ),
        },
        provider,
      );
      return {
        reference: payment.reference,
        data: {
          amount: order.total,
          url: payment.url,
          ...(provider === "opay"
            ? { merchantId: this.providers.config.OPAY_MERCHANT_ID }
            : {}),
          ...("providerOrderId" in payment
            ? { providerOrderId: payment.providerOrderId }
            : {}),
        },
      };
    });
    const data = parse<{ url?: string }>(result.data);
    return {
      ...this.publicOperation(result),
      ...(result.status === "pending" && data.url ? { url: data.url } : {}),
    };
  }

  async checkPayment(user: User, orderId: string) {
    this.market.auth(user, ["buyer", "creator"]);
    const order = this.market.order(orderId);
    if (order.buyerId !== user.id)
      throw new DomainError("Order not found.", 404);
    const op = this.market.store.get<Operation>(
      "SELECT * FROM service_operations WHERE kind='payment' AND subject_id=? AND environment=?",
      order.id,
      this.environment(),
    );
    if (!op) throw new DomainError("Start hosted checkout first.", 404);
    return this.publicOperation(await this.confirmPayment(op));
  }

  private async confirmPayment(op: Operation) {
    if (op.status === "succeeded") return op;
    const provider = op.payment_provider || "paystack";
    const reviewed = parse<{
      amount: number;
      merchantId?: string;
      providerOrderId?: string;
    }>(op.data);
    if (
      provider === "opay" &&
      reviewed.merchantId !== this.providers.config.OPAY_MERCHANT_ID
    )
      return this.update(
        op,
        "review",
        reviewed,
        op.reference,
        "The OPay merchant account changed. Restore the original test account before reconciling this payment.",
      );
    const verified = await this.providers.verifyPayment(
      op.reference || op.id,
      provider,
    );
    const order = this.market.order(op.subject_id);
    if (
      verified.reference !== (op.reference || op.id) ||
      verified.amount !== order.total ||
      reviewed.amount !== order.total ||
      (reviewed.providerOrderId &&
        reviewed.providerOrderId !== String(verified.id))
    )
      return this.update(
        op,
        "review",
        reviewed,
        op.reference || op.id,
        "Provider payment details do not match this order.",
      );
    if (verified.status !== "success")
      return this.update(
        op,
        ["failed", "abandoned", "reversed", "closed"].includes(verified.status)
          ? "review"
          : "pending",
        reviewed,
        verified.reference,
      );
    return this.market.store.tx(() => {
      const latest = this.operation(op.id);
      if (latest.status === "succeeded") return latest;
      const current = this.market.order(op.subject_id);
      if (
        current.reservationUntil <= this.market.now() ||
        !["awaiting_payment", "payment_failed", "payment_pending"].includes(
          current.status,
        )
      )
        return this.update(
          op,
          "review",
          reviewed,
          verified.reference,
          "Payment received after the order became unavailable. Reconcile with the provider; no fulfilment was released.",
        );
      this.market.payment(
        this.market.user(op.owner_id),
        {
          action: "payment",
          orderId: order.id,
          eventId: provider + "-" + verified.id,
          result: "success",
        },
        { operationId: op.id },
      );
      return this.update(
        op,
        "succeeded",
        {
          amount: order.total,
          providerTransactionId: String(verified.id),
          ...(reviewed.merchantId ? { merchantId: reviewed.merchantId } : {}),
        },
        verified.reference,
      );
    });
  }

  async startVerification(user: User, consent: boolean) {
    this.market.auth(user, ["vendor"]);
    if ((user.country || "NG") !== "NG")
      throw new DomainError(
        "A verification provider must be configured for your business country.",
        409,
      );
    requireService("verification", this.providers.config);
    if (!consent)
      throw new DomainError(
        "Consent is required before opening identity verification.",
      );
    this.market.ownVendor(user, false);
    const op = this.prepare(user, "verification", user.id, user.id, {
      consent: true,
      consentVersion: "dojah-hosted-test-v1",
    });
    const result = await this.perform(op, async () => {
      const session = await this.providers.startVerification(op.id, user.id);
      return {
        reference: session.reference,
        data: {
          consent: true,
          consentVersion: "dojah-hosted-test-v1",
          consentAt: now(),
          url: session.url,
        },
      };
    });
    const data = parse<{ url?: string }>(result.data);
    return {
      ...this.publicOperation(result),
      ...(result.status === "pending" && data.url ? { url: data.url } : {}),
    };
  }

  async checkVerification(user: User, id: string) {
    this.market.auth(user, ["vendor"]);
    return this.publicOperation(
      await this.confirmVerification(
        this.ownOperation(user, id, "verification"),
      ),
    );
  }

  private async confirmVerification(op: Operation) {
    if (op.status === "succeeded") return op;
    if (!op.reference)
      throw new DomainError(
        "No verification session was created. Review the operation.",
        409,
      );
    const verified = await this.providers.verifyIdentity(op.reference);
    return this.market.store.tx(() => {
      const result = this.update(
        op,
        verified.passed
          ? "succeeded"
          : ["Completed", "Failed", "Abandoned"].includes(verified.status)
            ? "review"
            : "pending",
        {
          ...parse<Record<string, unknown>>(op.data),
          status: verified.status,
          checksPassed: verified.passed,
        },
        verified.reference,
      );
      this.market.audit(
        op.owner_id,
        "provider.verification.checked",
        op.subject_id,
        "Dojah test result: " +
          (verified.passed
            ? "required ID/selfie checks passed; platform review still required"
            : verified.status),
      );
      return result;
    });
  }

  destinations(user: User) {
    this.market.auth(user, ["vendor", "admin"]);
    return this.market.store
      .all<Destination>(
        "SELECT * FROM service_payout_destinations" +
          (user.role === "admin" ? "" : " WHERE owner_id=?"),
        ...(user.role === "admin" ? [] : [user.id]),
      )
      .map(({ recipient_code: _code, ...destination }) => destination);
  }

  async setDestination(
    user: User,
    accountNumber: string,
    bankCode: string,
    consent: boolean,
  ) {
    this.market.auth(user, ["vendor"]);
    if ((user.country || "NG") !== "NG")
      throw new DomainError(
        "A payout provider must be configured for your business country.",
        409,
      );
    this.market.ownVendor(user, false);
    requireService("payouts", this.providers.config);
    if (!consent)
      throw new DomainError(
        "Confirm permission to verify this payout destination.",
      );
    const environment = this.environment();
    if (
      this.market.store.get(
        "SELECT 1 FROM service_operations WHERE kind='payout' AND subject_id IN (SELECT id FROM payouts WHERE user_id=?) AND status IN ('running','pending','review')",
        user.id,
      )
    )
      throw new DomainError(
        "An existing transfer must be reconciled before changing this destination.",
        409,
      );
    const recipient = await this.providers.createRecipient(
      accountNumber,
      bankCode,
    );
    this.market.store.run(
      "INSERT INTO service_payout_destinations VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(owner_id,environment) DO UPDATE SET recipient_code=excluded.recipient_code,account_name=excluded.account_name,bank_code=excluded.bank_code,last4=excluded.last4,status='review',updated_at=excluded.updated_at",
      user.id,
      environment,
      recipient.code,
      recipient.name,
      recipient.bankCode,
      recipient.last4,
      "review",
      now(),
    );
    this.market.audit(
      user.id,
      "provider.destination.saved",
      user.id,
      "Paystack test recipient; full account number not stored; manual approval required",
    );
    return { name: recipient.name, last4: recipient.last4, status: "review" };
  }

  approveDestination(admin: User, ownerId: string) {
    this.market.auth(admin, ["admin"]);
    const updated = this.market.store.run(
      "UPDATE service_payout_destinations SET status='approved',updated_at=? WHERE owner_id=? AND environment=? AND status='review'",
      now(),
      ownerId,
      this.environment(),
    );
    if (!updated.changes)
      throw new DomainError("No destination is awaiting review.", 409);
    this.market.audit(
      admin.id,
      "provider.destination.approved",
      ownerId,
      "Manual review of provider test payout destination",
    );
    return { message: "Test payout destination approved." };
  }

  async startPayout(admin: User, payoutId: string) {
    this.market.auth(admin, ["admin"]);
    requireService("payouts", this.providers.config);
    const environment = this.environment();
    const payout = this.market.store.get<{
      user_id: string;
      amount: number;
      status: string;
    }>("SELECT * FROM payouts WHERE id=?", payoutId);
    if (!payout) throw new DomainError("Payout not found.", 404);
    const destination = this.market.store.get<Destination>(
      "SELECT * FROM service_payout_destinations WHERE owner_id=? AND environment=? AND status='approved'",
      payout.user_id,
      environment,
    );
    if (!destination)
      throw new DomainError(
        "A reviewed provider payout destination is required.",
        409,
      );
    const op = this.prepare(admin, "payout", payoutId, payoutId, {
      amount: payout.amount,
      recipient: destination.recipient_code,
      ownerId: payout.user_id,
    });
    const result = await this.perform(op, async () => {
      this.market.store.tx(() => {
        const current = this.market.store.get<{ status: string }>(
          "SELECT status FROM payouts WHERE id=?",
          payoutId,
        )!;
        if (current.status === "eligible")
          this.market.submitPayout(payoutId, admin.id);
        else if (current.status !== "submitted")
          throw new DomainError(
            "Only an eligible payout can start a provider transfer.",
            409,
          );
        const record = this.market.store.get<{ data: string }>(
          "SELECT data FROM payouts WHERE id=?",
          payoutId,
        )!;
        for (const lineId of parse<Payout>(record.data).lineIds) {
          if (
            this.market.store.get(
              "SELECT 1 FROM disputes WHERE line_id=? AND status IN ('open','appeal','exchange','replacement')",
              lineId,
            )
          )
            throw new DomainError("A disputed line cannot be paid out.", 409);
        }
      });
      const sent = await this.providers.transfer({
        reference: op.id,
        amount: payout.amount,
        recipient: destination.recipient_code,
      });
      if (sent.reference !== op.id || sent.amount !== payout.amount)
        throw new ServiceError(
          "Provider transfer details did not match. Reconcile before proceeding.",
          502,
          true,
        );
      return {
        reference: sent.reference,
        data: {
          amount: payout.amount,
          recipient: destination.recipient_code,
          ownerId: payout.user_id,
          transferCode: sent.transfer_code,
          providerStatus: sent.status,
        },
      };
    });
    return this.publicOperation(result);
  }

  async checkPayout(admin: User, id: string) {
    this.market.auth(admin, ["admin"]);
    const op = this.operation(id);
    if (op.kind !== "payout" || op.environment !== this.environment())
      throw new DomainError("Payout operation not found.", 404);
    return this.publicOperation(await this.confirmPayout(op));
  }

  private async confirmPayout(op: Operation) {
    if (op.status === "succeeded") return op;
    const verified = await this.providers.verifyTransfer(op.reference || op.id);
    const expected = parse<{
      amount: number;
      recipient: string;
      transferCode?: string;
    }>(op.data);
    if (
      verified.reference !== (op.reference || op.id) ||
      verified.amount !== expected.amount ||
      (expected.transferCode &&
        verified.transfer_code !== expected.transferCode) ||
      (typeof verified.recipient === "object" &&
        verified.recipient.recipient_code !== expected.recipient)
    )
      return this.update(
        op,
        "review",
        expected,
        op.reference || op.id,
        "Provider transfer details did not match this payout.",
      );
    if (verified.status !== "success")
      return this.update(
        op,
        ["failed", "reversed"].includes(verified.status) ? "review" : "pending",
        { ...expected, providerStatus: verified.status },
        verified.reference,
      );
    return this.market.store.tx(() => {
      if (this.operation(op.id).status === "succeeded")
        return this.operation(op.id);
      this.market.confirmProviderPayout(op.subject_id, op.id);
      return this.update(
        op,
        "succeeded",
        { ...expected, transferCode: verified.transfer_code },
        verified.reference,
      );
    });
  }

  async testMessage(admin: User, channel: "email" | "sms", key: string) {
    this.market.auth(admin, ["admin"]);
    requireService(channel, this.providers.config);
    const op = this.prepare(admin, channel, admin.id, key, {
      template: "outfynd-connection-test-v1",
    });
    const result = await this.perform(op, async () => {
      const text =
        "Outfynd connection test. Your messaging provider accepted a test notification. No order or payment was created.";
      const sent =
        channel === "email"
          ? await this.providers.sendEmail({
              to:
                this.providers.config.OUTFYND_TEST_EMAIL_TO ||
                "delivered@resend.dev",
              subject: "Outfynd email connection test",
              text,
              key: op.id,
            })
          : await this.providers.sendSMS({
              to: this.providers.config.OUTFYND_TEST_SMS_TO!,
              text,
            });
      return {
        reference: sent.reference,
        status: "accepted",
        data: { providerAccepted: true },
      };
    });
    return this.publicOperation(result);
  }

  async quoteShipment(
    admin: User,
    packageId: string,
    input: Omit<ShippingInput, "items"> & {
      weights: { lineId: string; weightKg: number }[];
    },
    key: string,
  ) {
    this.market.auth(admin, ["admin"]);
    requireService("delivery", this.providers.config);
    const parcel = this.market.store.get<{ order_id: string }>(
      "SELECT order_id FROM packages WHERE id=?",
      packageId,
    );
    if (!parcel) throw new DomainError("Package not found.", 404);
    const order = this.market.order(parcel.order_id);
    if ((order.country || "NG") !== "NG")
      throw new DomainError(
        "A delivery provider must be configured for the destination country.",
        409,
      );
    const savedParcel = order.packages.find((p) => p.id === packageId)!;
    if (
      !["paid", "delivered", "partially_refunded"].includes(order.status) ||
      savedParcel.status !== "consolidated"
    )
      throw new DomainError(
        "Only a paid, consolidated parcel can be quoted for carrier dispatch.",
        409,
      );
    const items = savedParcel.lines.map((id) => {
      const line = order.lines.find((l) => l.id === id)!;
      const weight = input.weights.find((item) => item.lineId === id);
      if (!weight)
        throw new DomainError("Enter measured weights for every parcel line.");
      return {
        name: line.snapshot.name,
        unitAmount: line.snapshot.price,
        quantity: line.snapshot.quantity,
        weightKg: weight.weightKg,
      };
    });
    const shipping = shippingInputSchema.parse({ ...input, items });
    const day = Date.parse(shipping.pickupDate + "T00:00:00+01:00");
    if (
      !Number.isFinite(day) ||
      day < Date.now() - 86400000 ||
      day > Date.now() + 7 * 86400000
    )
      throw new DomainError(
        "Choose a valid pickup date within the next seven days.",
      );
    const op = this.prepare(admin, "quote", packageId, key, shipping);
    const result = await this.perform(op, async () => ({
      status: "succeeded",
      data: await this.providers.quoteDelivery(shipping),
    }));
    return {
      ...this.publicOperation(result),
      ...(result.status === "succeeded" ? { quote: parse(result.data) } : {}),
    };
  }

  async bookShipment(
    admin: User,
    quoteId: string,
    serviceCode: string,
    courierId: string,
    expectedAmount: number,
  ) {
    this.market.auth(admin, ["admin"]);
    requireService("delivery", this.providers.config);
    const quote = this.ownOperation(admin, quoteId, "quote");
    if (
      quote.status !== "succeeded" ||
      Date.parse(quote.created_at) < Date.now() - 30 * 60000
    )
      throw new DomainError("Refresh the delivery quote before booking.", 409);
    const data = parse<Awaited<ReturnType<Providers["quoteDelivery"]>>>(
      quote.data,
    );
    const rate = data.rates.find(
      (rate) =>
        rate.serviceCode === serviceCode && rate.courierId === courierId,
    );
    if (!rate || rate.amount !== expectedAmount)
      throw new DomainError(
        "Review the selected carrier and quoted delivery amount.",
        409,
      );
    const parcel = this.market.store.get<{ status: string }>(
      "SELECT status FROM packages WHERE id=?",
      quote.subject_id,
    );
    if (parcel?.status !== "consolidated")
      throw new DomainError(
        "This parcel is not ready for carrier dispatch.",
        409,
      );
    const op = this.prepare(
      admin,
      "shipment",
      quote.subject_id,
      quote.subject_id,
      { quoteId, serviceCode, courierId, expectedAmount },
    );
    const result = await this.perform(op, async () => {
      const booked = await this.providers.bookDelivery({
        token: data.token,
        serviceCode: rate.serviceCode,
        courierId: rate.courierId,
      });
      return {
        status: "accepted",
        reference: booked.reference,
        data: {
          courier: rate.courier,
          amount: rate.amount,
          providerStatus: booked.status,
        },
      };
    });
    return { ...this.publicOperation(result), reference: result.reference };
  }

  enqueueEvent(provider: "paystack" | "dojah" | "opay", event: unknown) {
    const parsed = z
      .object({
        event: z.string().max(100).optional(),
        reference_id: z.string().max(256).optional(),
        data: z
          .object({
            id: z.union([z.string(), z.number()]).optional(),
            reference: z.string().max(256).optional(),
            reference_id: z.string().max(256).optional(),
          })
          .passthrough()
          .optional(),
      })
      .passthrough()
      .safeParse(event);
    if (!parsed.success) throw new DomainError("Invalid provider event.");
    const value = parsed.data;
    const kind: Kind | undefined =
      provider === "dojah"
        ? "verification"
        : provider === "opay"
          ? "payment"
          : value.event === "charge.success"
            ? "payment"
            : value.event?.startsWith("transfer.")
              ? "payout"
              : undefined;
    const reference =
      provider === "dojah"
        ? value.reference_id || value.data?.reference_id
        : value.data?.reference;
    if (!kind || !reference) return { queued: false };
    const op = this.market.store.get<Operation>(
      "SELECT * FROM service_operations WHERE kind=? AND environment=? AND (reference=? OR id=?)",
      kind,
      this.environment(),
      reference,
      reference,
    );
    if (!op) return { queued: false };
    if (kind === "payment" && op.payment_provider !== provider)
      return { queued: false };
    if (provider === "opay" && value.event === "payment.refunded")
      this.update(
        op,
        "review",
        parse(op.data),
        op.reference,
        "OPay reported a refund. Reconcile the provider payment before changing the ledger.",
        true,
      );
    if (value.event === "transfer.reversed")
      this.update(
        op,
        "review",
        parse(op.data),
        op.reference,
        "A transfer reversal was reported. Reconcile with the provider before changing the ledger.",
        true,
      );
    const fingerprint = createHash("sha256")
      .update(
        json({
          provider,
          event: value.event || "verification",
          reference,
          id: value.data?.id || "result",
        }),
      )
      .digest("hex");
    const result = this.market.store.run(
      "INSERT OR IGNORE INTO service_events VALUES(?,?,?,?,?,?,?,?)",
      fingerprint,
      provider,
      op.id,
      "queued",
      0,
      now(),
      null,
      now(),
    );
    return { queued: result.changes === 1 };
  }

  async processEvents(limit = 10) {
    this.market.store.run(
      "UPDATE service_events SET status='retry',run_at=? WHERE status='running' AND run_at<?",
      now(),
      new Date(Date.now() - 5 * 60000).toISOString(),
    );
    this.market.store.run(
      "UPDATE service_operations SET status='review',error='The previous process ended before the provider response was saved. Reconcile before retrying.',updated_at=? WHERE status='running' AND updated_at<?",
      now(),
      new Date(Date.now() - 5 * 60000).toISOString(),
    );
    const events = this.market.store.all<{
      id: string;
      operation_id: string;
      attempts: number;
    }>(
      "SELECT * FROM service_events WHERE status IN ('queued','retry') AND run_at<=? ORDER BY created_at LIMIT ?",
      now(),
      Math.min(Math.max(limit, 1), 50),
    );
    for (const event of events) {
      const claimed = this.market.store.run(
        "UPDATE service_events SET status='running',attempts=attempts+1,run_at=? WHERE id=? AND status IN ('queued','retry')",
        now(),
        event.id,
      );
      if (!claimed.changes) continue;
      try {
        const op = this.operation(event.operation_id);
        if (op.kind === "payment") await this.confirmPayment(op);
        else if (op.kind === "payout") await this.confirmPayout(op);
        else if (op.kind === "verification") await this.confirmVerification(op);
        this.market.store.run(
          "UPDATE service_events SET status='completed',error=NULL WHERE id=?",
          event.id,
        );
      } catch {
        this.market.store.run(
          "UPDATE service_events SET status=?,run_at=?,error=? WHERE id=?",
          event.attempts >= 4 ? "review" : "retry",
          new Date(
            Date.now() + Math.min(3600000, 30000 * 2 ** event.attempts),
          ).toISOString(),
          "Provider reconciliation could not complete. No new external action was started.",
          event.id,
        );
      }
    }
    return { processed: events.length };
  }
}
