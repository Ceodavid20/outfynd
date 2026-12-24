import { beforeEach, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store, json } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import {
  Providers,
  type ServiceFetch,
} from "../packages/domain/src/services/providers";
import { ServiceCoordinator } from "../packages/domain/src/services/coordinator";
import type { ServiceConfig } from "../packages/domain/src/services/config";
import type { Command } from "../packages/domain/src/index";

process.env.OUTFYND_MODE = "demo";
process.env.OUTFYND_SERVICES_ENV = "off";
const config: ServiceConfig = {
  OUTFYND_PAYMENT_PROVIDER: "paystack",
  OUTFYND_SERVICES_ENV: "test",
  OUTFYND_ORIGIN: "http://127.0.0.1:3000",
  PAYSTACK_SECRET_KEY: "sk_test_unit",
  DOJAH_APP_ID: "unit",
  DOJAH_SECRET_KEY: "unit",
  RESEND_API_KEY: "unit",
  OUTFYND_EMAIL_FROM: "tests@example.test",
  SHIPBUBBLE_API_KEY: "sb_sandbox_unit",
  SHIPBUBBLE_TEST_KEY_CONFIRMED: "true",
};
let m: Marketplace, c: ServiceCoordinator;
let remote: ServiceFetch;
let initialized: { reference: string; amount: number };
let initializeCount: number, verifyCount: number, transferCount: number;
let verificationStatus: string,
  verifiedAmountOffset: number,
  paymentStatus: string;
let sentTransfer: { reference: string; amount: number; recipient: string };
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
  initializeCount = verifyCount = transferCount = verifiedAmountOffset = 0;
  verificationStatus = "Ongoing";
  paymentStatus = "success";
  remote = async (url, init) => {
    const body = init.body ? JSON.parse(init.body as string) : {};
    if (url.endsWith("/transaction/initialize")) {
      initializeCount++;
      initialized = body;
      return Response.json({
        status: true,
        data: {
          reference: body.reference,
          authorization_url: "https://checkout.paystack.com/unit",
          access_code: "unit",
        },
      });
    }
    if (url.includes("/transaction/verify/")) {
      verifyCount++;
      return Response.json({
        status: true,
        data: {
          id: 123456,
          reference: initialized.reference,
          status: paymentStatus,
          amount: initialized.amount + verifiedAmountOffset,
          currency: "NGN",
          domain: "test",
        },
      });
    }
    if (url.includes("/verification/initiate"))
      return Response.json({
        entity: { ucode: "unit-code", reference_id: "DJ-unit" },
      });
    if (url.includes("/verification?"))
      return Response.json({
        reference_id: "DJ-unit",
        verification_status: verificationStatus,
        data: { id: { status: true }, selfie: { status: true } },
      });
    if (url.includes("/bank/resolve?"))
      return Response.json({
        status: true,
        data: { account_number: "0123456789", account_name: "Unit seller" },
      });
    if (url.endsWith("/transferrecipient"))
      return Response.json({
        status: true,
        data: {
          recipient_code: "RCP_unit",
          active: true,
          domain: "test",
          details: { account_number: "0123456789", bank_code: "058" },
        },
      });
    if (url.endsWith("/transfer")) {
      transferCount++;
      sentTransfer = body;
      return Response.json({
        status: true,
        data: {
          ...body,
          recipient: { recipient_code: body.recipient },
          status: "pending",
          domain: "test",
          transfer_code: "TRF_unit",
        },
      });
    }
    if (url.includes("/transfer/verify/"))
      return Response.json({
        status: true,
        data: {
          ...sentTransfer,
          recipient: { recipient_code: sentTransfer.recipient },
          status: "success",
          domain: "test",
          currency: "NGN",
          transfer_code: "TRF_unit",
        },
      });
    if (url.endsWith("/emails")) return Response.json({ id: "email-unit" });
    throw Error("Unexpected unit-test provider URL: " + url);
  };
  c = new ServiceCoordinator(
    m,
    new Providers(config, (url, init) => remote(url, init)),
  );
});
afterEach(() => m.store.close());
const act = (user: string, command: Command) =>
  m.execute(m.user(user), command);
function order() {
  const variant = m
    .product("piece-1-1")
    .variants.find((variant) => variant.size === "L")!;
  act("david", {
    action: "addBag",
    items: [{ variantId: variant.id, quantity: 1 }],
  });
  return act("david", {
    action: "checkout",
    key: "provider-test-checkout",
    city: "Lagos",
    address: "17 Synthetic Example Street, Yaba",
    deliveryMode: "consolidated",
  }).id!;
}
function deliveredOrder() {
  const id = order();
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "sim-fixture",
    result: "success",
  });
  for (const line of m.order(id).lines)
    act(m.vendor(line.vendorId).ownerId, {
      action: "fulfil",
      lineId: line.id,
      variantConfirmed: true,
      evidence: "demo:ordered-variant",
    });
  for (const parcel of m.order(id).packages) {
    for (const [user, kind] of [
      ["rider", "collected"],
      ["hub", "hub_received"],
      ["hub", "consolidated"],
      ["rider", "dispatched"],
    ] as const)
      act(user, {
        action: "scan",
        packageId: parcel.id,
        code: parcel.code,
        kind,
      });
  }
  act("david", {
    action: "receive",
    orderId: id,
    code: id.slice(-6).toUpperCase(),
  });
  act("admin", { action: "advanceClock", hours: 49 });
  return id;
}

test("hosted payment is owner-bound, starts once and cannot use the payment simulator", async () => {
  const id = order();
  await assert.rejects(() => c.startPayment(m.user("admin"), id), /workspace/);
  const other = act("david", {
    action: "signUp",
    name: "Other shopper",
    email: "other@example.test",
    password: "a-strong-unit-password",
    city: "Lagos",
  }).session!;
  await assert.rejects(
    () => c.startPayment(m.actor(other)!, id),
    /Order not found/,
  );
  const first = await c.startPayment(m.user("david"), id);
  const again = await c.startPayment(m.user("david"), id);
  assert.equal(first.id, again.id);
  assert.equal(initializeCount, 1);
  assert.equal(m.order(id).status, "awaiting_payment");
  assert.equal(m.order(id).paymentProvider, "paystack-test");
  assert.throws(
    () =>
      act("david", {
        action: "payment",
        orderId: id,
        eventId: "forged-client-result",
        result: "success",
      }),
    /hosted checkout/,
  );
  assert.ok(!JSON.stringify(first).includes("sk_test"));
  const switched = new ServiceCoordinator(
    m,
    new Providers({ ...config, OUTFYND_PAYMENT_PROVIDER: "opay" }, remote),
  );
  assert.equal((await switched.startPayment(m.user("david"), id)).id, first.id);
  await switched.checkPayment(m.user("david"), id);
  assert.equal(m.order(id).status, "paid");
  assert.equal(verifyCount, 1);
});

test("only server-verified success settles stock and duplicate checks create no extra ledger entries", async () => {
  const id = order();
  await c.startPayment(m.user("david"), id);
  paymentStatus = "ongoing";
  await c.checkPayment(m.user("david"), id);
  assert.equal(m.order(id).status, "awaiting_payment");
  paymentStatus = "success";
  assert.equal((await c.checkPayment(m.user("david"), id)).status, "succeeded");
  assert.equal(m.order(id).status, "paid");
  const ledger = m.store.all("SELECT * FROM ledger").length;
  await c.checkPayment(m.user("david"), id);
  assert.equal(m.store.all("SELECT * FROM ledger").length, ledger);
  assert.equal(
    m.store.get<{ n: number }>("SELECT COUNT(*) n FROM payment_events")!.n,
    1,
  );
});

test("wrong payment amount and success after reservation expiry require review without fulfilment", async () => {
  const id = order();
  await c.startPayment(m.user("david"), id);
  verifiedAmountOffset = 100;
  assert.equal((await c.checkPayment(m.user("david"), id)).status, "review");
  assert.equal(m.order(id).status, "awaiting_payment");
  verifiedAmountOffset = 0;
  act("admin", { action: "advanceClock", hours: 1 });
  const result = await c.checkPayment(m.user("david"), id);
  assert.equal(result.status, "review");
  assert.match(result.error!, /unavailable/);
  assert.equal(m.order(id).packages.length, 0);
  assert.equal(m.store.all("SELECT * FROM ledger").length, 0);
});

test("an early verified callback cannot be overwritten by a late initialize response", async () => {
  const id = order(),
    normal = remote;
  remote = async (url, init) => {
    const response = await normal(url, init);
    if (url.endsWith("/transaction/initialize"))
      await c.checkPayment(m.user("david"), id);
    return response;
  };
  const result = await c.startPayment(m.user("david"), id);
  assert.equal(result.status, "succeeded");
  assert.equal(m.order(id).status, "paid");
});

test("accepted webhook events are persisted once and reconciled against the provider", async () => {
  const id = order();
  await c.startPayment(m.user("david"), id);
  const event = {
    event: "charge.success",
    data: {
      reference: initialized.reference,
      id: 123456,
      customer: { email: "private@example.test" },
    },
  };
  assert.equal(c.enqueueEvent("paystack", event).queued, true);
  assert.equal(c.enqueueEvent("paystack", event).queued, false);
  assert.equal(m.order(id).status, "awaiting_payment");
  assert.ok(
    !JSON.stringify(m.store.all("SELECT * FROM service_events")).includes(
      "private@example.test",
    ),
  );
  await c.processEvents();
  assert.equal(m.order(id).status, "paid");
  assert.equal(verifyCount, 1);
  assert.equal(
    m.store.get<{ status: string }>("SELECT status FROM service_events")!
      .status,
    "completed",
  );
  assert.equal(
    c.enqueueEvent("paystack", {
      event: "charge.success",
      data: { reference: "unowned-reference", id: 7 },
    }).queued,
    false,
  );
});

test("provider reconciliation retries do not restart an external action", async () => {
  const id = order();
  await c.startPayment(m.user("david"), id);
  c.enqueueEvent("paystack", {
    event: "charge.success",
    data: { reference: initialized.reference, id: 1 },
  });
  remote = async () => {
    throw Error("temporary unit outage");
  };
  await c.processEvents();
  assert.equal(
    m.store.get<{ status: string }>("SELECT status FROM service_events")!
      .status,
    "retry",
  );
  assert.equal(initializeCount, 1);
  assert.equal(m.order(id).status, "awaiting_payment");
});

test("identity sessions require consent, resume pending links and never approve a seller automatically", async () => {
  const vendor = m.user("vendor-lagos");
  m.store.run(
    "UPDATE vendors SET status='pending' WHERE owner_id=?",
    vendor.id,
  );
  await assert.rejects(() => c.startVerification(vendor, false), /Consent/);
  const initial = await c.startVerification(vendor, true);
  await c.checkVerification(vendor, initial.id);
  assert.equal((await c.startVerification(vendor, true)).url, initial.url);
  verificationStatus = "Completed";
  assert.equal(
    (await c.checkVerification(vendor, initial.id)).status,
    "succeeded",
  );
  assert.equal(m.ownVendor(vendor, false).status, "pending");
  const saved = m.store.get<{ data: string }>(
    "SELECT data FROM service_operations WHERE id=?",
    initial.id,
  )!;
  assert.ok(JSON.parse(saved.data).consentAt);
});

test("test emails are admin-only, deduplicated and accepted is not delivered", async () => {
  await assert.rejects(
    () => c.testMessage(m.user("vendor-lagos"), "email", "unit-key"),
    /workspace/,
  );
  let emailCalls = 0;
  const normal = remote;
  remote = async (url, init) => {
    if (url.endsWith("/emails")) emailCalls++;
    return normal(url, init);
  };
  const first = await c.testMessage(m.user("admin"), "email", "unit-key");
  await c.testMessage(m.user("admin"), "email", "unit-key");
  assert.equal(first.status, "accepted");
  assert.equal(emailCalls, 1);
});

test("interrupted non-idempotent sends are held for review instead of being retried", async () => {
  remote = async () => {
    throw Error("unit disconnect");
  };
  await assert.rejects(
    () => c.testMessage(m.user("admin"), "email", "unit-key"),
    /interrupted/,
  );
  assert.equal(
    (await c.testMessage(m.user("admin"), "email", "unit-key")).status,
    "review",
  );
});

test("payout recipients store no full account numbers and require staff review before a test transfer", async () => {
  deliveredOrder();
  const payout = m.store.get<{ id: string; user_id: string }>(
    "SELECT * FROM payouts",
  )!;
  const vendor = m.user(payout.user_id);
  await c.setDestination(vendor, "0123456789", "058", true);
  assert.ok(
    !JSON.stringify(
      m.store.all("SELECT * FROM service_payout_destinations"),
    ).includes("0123456789"),
  );
  assert.ok(!JSON.stringify(c.destinations(vendor)).includes("RCP_unit"));
  await assert.rejects(
    () => c.startPayout(m.user("admin"), payout.id),
    /reviewed provider/,
  );
  c.approveDestination(m.user("admin"), vendor.id);
  const sent = await c.startPayout(m.user("admin"), payout.id);
  assert.equal(transferCount, 1);
  assert.equal(
    m.store.get<{ status: string }>(
      "SELECT status FROM payouts WHERE id=?",
      payout.id,
    )!.status,
    "submitted",
  );
  assert.throws(
    () =>
      act("admin", { action: "payout", id: payout.id, decision: "confirm" }),
    /managed by its provider/,
  );
  await c.checkPayout(m.user("admin"), sent.id);
  assert.equal(
    m.store.get<{ status: string }>(
      "SELECT status FROM payouts WHERE id=?",
      payout.id,
    )!.status,
    "bank_confirmed",
  );
  const ledger = m.store.all("SELECT * FROM ledger").length;
  await c.checkPayout(m.user("admin"), sent.id);
  assert.equal(m.store.all("SELECT * FROM ledger").length, ledger);
});

test("a payout held after transfer initiation is not released by a successful callback", async () => {
  deliveredOrder();
  const payout = m.store.get<{ id: string; user_id: string }>(
    "SELECT * FROM payouts",
  )!;
  await c.setDestination(m.user(payout.user_id), "0123456789", "058", true);
  c.approveDestination(m.user("admin"), payout.user_id);
  const sent = await c.startPayout(m.user("admin"), payout.id);
  m.store.run("UPDATE payouts SET status='held' WHERE id=?", payout.id);
  await assert.rejects(
    () => c.checkPayout(m.user("admin"), sent.id),
    /Submit the payout/,
  );
  assert.equal(
    m.store.get<{ n: number }>(
      "SELECT COUNT(*) n FROM ledger WHERE account='bank'",
    )!.n,
    0,
  );
});

test("carrier booking uses reviewed rate/parcel snapshots and never auto-retries an unknown booking", async () => {
  const id = order();
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "sim-fixture",
    result: "success",
  });
  const parcel = m.order(id).packages[0];
  const originalDelivery = m.order(id).delivery;
  m.store.run(
    "UPDATE packages SET status='consolidated' WHERE id=?",
    parcel.id,
  );
  const normal = remote;
  let bookings = 0;
  remote = async (url, init) => {
    if (url.endsWith("/fetch_rates"))
      return Response.json({
        status: "success",
        data: {
          request_token: "quote-unit",
          couriers: [
            {
              courier_id: 1,
              courier_name: "Unit carrier",
              service_code: "unit",
              total: 1500,
              rate_card_amount: 1500,
              currency: "NGN",
              rate_card_currency: "NGN",
              service_type: "pickup",
            },
          ],
        },
      });
    if (url.endsWith("/shipping/labels")) {
      bookings++;
      throw Error("unknown unit booking");
    }
    return normal(url, init);
  };
  const quote = await c.quoteShipment(
    m.user("admin"),
    parcel.id,
    {
      senderAddressCode: 1,
      receiverAddressCode: 2,
      categoryId: 3,
      pickupDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      dimensions: { length: 20, width: 20, height: 10 },
      weights: parcel.lines.map((lineId) => ({ lineId, weightKg: 0.6 })),
    },
    "unit-quote",
  );
  await assert.rejects(
    () => c.bookShipment(m.user("admin"), quote.id, "unit", "1", 1),
    /quoted delivery/,
  );
  await assert.rejects(
    () =>
      c.bookShipment(
        m.user("admin"),
        quote.id,
        "unit",
        "another-carrier",
        150000,
      ),
    /quoted delivery/,
  );
  await assert.rejects(
    () => c.bookShipment(m.user("admin"), quote.id, "unit", "1", 150000),
    /interrupted/,
  );
  const again = await c.bookShipment(
    m.user("admin"),
    quote.id,
    "unit",
    "1",
    150000,
  );
  assert.equal(again.status, "review");
  assert.equal(bookings, 1);
  assert.equal(m.order(id).delivery, originalDelivery);
});

test("abandoned running operations become review cases without another external request", async () => {
  const admin = m.user("admin");
  const sent = await c.testMessage(admin, "email", "stale-key");
  m.store.run(
    "UPDATE service_operations SET status='running',updated_at=?,data=? WHERE id=?",
    "2000-01-01T00:00:00.000Z",
    json({ template: "unit" }),
    sent.id,
  );
  remote = async () => {
    throw Error("No network expected");
  };
  await c.processEvents();
  assert.equal(c.list(admin)[0].status, "review");
});
