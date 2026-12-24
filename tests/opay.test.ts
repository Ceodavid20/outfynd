import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Store, rootDir } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import { ServiceCoordinator } from "../packages/domain/src/services/coordinator";
import {
  Providers,
  type ServiceFetch,
} from "../packages/domain/src/services/providers";
import {
  OPayPayments,
  verifiedOPayCallback,
} from "../packages/domain/src/services/opay";
import {
  paymentProvider,
  serviceReadiness,
  type ServiceConfig,
} from "../packages/domain/src/services/config";

process.env.OUTFYND_MODE = "demo";
process.env.OUTFYND_SERVICES_ENV = "off";
const config: ServiceConfig = {
  OUTFYND_SERVICES_ENV: "test",
  OUTFYND_PAYMENT_PROVIDER: "opay",
  OUTFYND_ORIGIN: "http://127.0.0.1:3000",
  OPAY_MERCHANT_ID: "256600000000001",
  OPAY_PUBLIC_KEY: "OPAYPUB-unit-test",
  OPAY_SECRET_KEY: "OPAYPRV-unit-test",
  OPAY_TEST_KEYS_CONFIRMED: "true",
  OPAY_CALLBACK_ORIGIN: "https://callbacks.example.test",
  PAYSTACK_SECRET_KEY: "sk_test_unit",
};
const input = {
  reference: "of-unit-reference",
  amount: 1234500,
  email: "buyer@example.test",
  orderId: "order-unit",
  expiresInMinutes: 8,
};
const response = (
  reference = input.reference,
  amount = input.amount,
  status = "INITIAL",
  extras = {},
) => ({
  code: "00000",
  data: {
    reference,
    orderNo: "OPAY-100",
    status,
    amount: { total: amount, currency: "NGN" },
    cashierUrl:
      "https://sandboxcashier.opaycheckout.com/apiCashier/redirect/payment/checkout?orderToken=unit",
    ...extras,
  },
});

test("OPay checkout defaults require confirmed test keys and HTTPS callbacks; payouts remain separate", () => {
  assert.equal(paymentProvider({}), "opay");
  const ready = serviceReadiness(config);
  assert.equal(ready.find((s) => s.name === "payments")!.provider, "OPay");
  assert.equal(ready.find((s) => s.name === "payouts")!.provider, "Paystack");
  assert.equal(ready.find((s) => s.name === "payments")!.available, true);
  for (const change of [
    { OPAY_TEST_KEYS_CONFIRMED: "false" },
    { OPAY_SECRET_KEY: "" },
    { OPAY_CALLBACK_ORIGIN: "http://public.example.test" },
    { OPAY_CALLBACK_ORIGIN: "" },
    { OUTFYND_SERVICES_ENV: "off" },
    { OUTFYND_SERVICES_ENV: "live" },
  ])
    assert.equal(
      serviceReadiness({ ...config, ...change }).find(
        (s) => s.name === "payments",
      )!.available,
      false,
    );
  assert.throws(
    () => paymentProvider({ OUTFYND_PAYMENT_PROVIDER: "unknown" }),
    /must be/,
  );
  for (const secret of [config.OPAY_SECRET_KEY!, config.OPAY_PUBLIC_KEY!])
    assert.ok(!JSON.stringify(ready).includes(secret));
});

test("OPay hosted checkout binds integer kobo, public-key auth, expiry and return/callback URLs", async () => {
  const client = new OPayPayments(config, async (url, init) => {
    assert.equal(
      url,
      "https://testapi.opaycheckout.com/api/v1/international/cashier/create",
    );
    assert.equal(
      (init.headers as Record<string, string>).Authorization,
      "Bearer " + config.OPAY_PUBLIC_KEY,
    );
    assert.equal(
      (init.headers as Record<string, string>).MerchantId,
      config.OPAY_MERCHANT_ID,
    );
    const body = JSON.parse(init.body as string);
    assert.deepEqual(body.amount, { currency: "NGN", total: 1234500 });
    assert.equal(
      body.returnUrl,
      "http://127.0.0.1:3000/orders/order-unit?payment_return=1",
    );
    assert.equal(
      body.cancelUrl,
      "http://127.0.0.1:3000/orders/order-unit?payment_cancelled=1",
    );
    assert.equal(
      body.callbackUrl,
      "https://callbacks.example.test/api/webhooks/opay",
    );
    assert.equal(body.expireAt, 8);
    assert.equal(body.customerVisitSource, "BROWSER");
    assert.ok(!JSON.stringify(body).includes(config.OPAY_SECRET_KEY!));
    return Response.json(response());
  });
  assert.equal((await client.initialize(input)).providerOrderId, "OPAY-100");
});

test("OPay status uses exact sorted JSON and HMAC-SHA512; only successful non-voided responses confirm", async () => {
  for (const [status, mapped] of [
    ["INITIAL", "pending"],
    ["PENDING", "pending"],
    ["SUCCESS", "success"],
    ["FAIL", "failed"],
    ["CLOSE", "closed"],
  ]) {
    const client = new OPayPayments(config, async (url, init) => {
      assert.equal(
        url,
        "https://testapi.opaycheckout.com/api/v1/international/cashier/status",
      );
      const signed = '{"country":"NG","reference":"of-unit-reference"}';
      assert.equal(init.body, signed);
      assert.equal(
        (init.headers as Record<string, string>).Authorization,
        "Bearer " +
          createHmac("sha512", config.OPAY_SECRET_KEY!)
            .update(signed)
            .digest("hex"),
      );
      return Response.json(response(input.reference, input.amount, status));
    });
    assert.equal((await client.verify(input.reference)).status, mapped);
  }
  assert.equal(
    (
      await new OPayPayments(config, async () =>
        Response.json(
          response(input.reference, input.amount, "SUCCESS", {
            isVoided: true,
          }),
        ),
      ).verify(input.reference)
    ).status,
    "reversed",
  );
});

test("OPay rejects incorrect references/amounts/currencies and non-sandbox redirect destinations", async () => {
  for (const data of [
    response("different-reference"),
    response(input.reference, input.amount + 100),
    response(input.reference, input.amount, "INITIAL", {
      cashierUrl: "https://cashier.opaycheckout.com/live",
    }),
    response(input.reference, input.amount, "INITIAL", {
      cashierUrl: "https://sandboxcashier.opaycheckout.com.evil.example/",
    }),
    response(input.reference, input.amount, "INITIAL", {
      amount: { total: input.amount, currency: "USD" },
    }),
  ])
    await assert.rejects(() =>
      new OPayPayments(config, async () => Response.json(data)).initialize(
        input,
      ),
    );
  let calls = 0;
  await assert.rejects(() =>
    new OPayPayments(
      { ...config, OPAY_TEST_KEYS_CONFIRMED: "false" },
      async () => {
        calls++;
        return Response.json(response());
      },
    ).initialize(input),
  );
  assert.equal(calls, 0);
});

test("OPay callback verification matches its published SHA3-512 interoperability fixture", () => {
  // Public example from OPay's callback-signature documentation, not an account credential.
  const demoKey = "OPAYPRV16498196872570.13953388019021462";
  const event = {
    type: "transaction-status",
    payload: {
      amount: "49160",
      currency: "NGN",
      reference: "10023",
      refunded: false,
      status: "SUCCESS",
      timestamp: "2022-05-07T06:20:46Z",
      token: "220507145660712931829",
      transactionId: "220507145660712931829",
    },
    sha512:
      "9f605d69f04e94172875dc156537071cead060bbcaeaca94a7b8805af9f89611e2fdf6836713c9c90b028ca7e4470b1356e996975f2abc862315aaa9b7f2ae2d",
  };
  assert.equal(verifiedOPayCallback(event, demoKey), true);
  for (const change of [
    { amount: "49161" },
    { reference: "another-order" },
    { refunded: true },
    { status: "FAIL" },
    { token: "tampered" },
  ])
    assert.equal(
      verifiedOPayCallback(
        { ...event, payload: { ...event.payload, ...change } },
        demoKey,
      ),
      false,
    );
  assert.equal(verifiedOPayCallback({ ...event, sha512: "f" }, demoKey), false);
  assert.equal(verifiedOPayCallback(event, ""), false);
  assert.equal(verifiedOPayCallback({ payload: {} }, demoKey), false);
});

test("OPay duplicate-reference and service errors require reconciliation without exposing provider payloads", async () => {
  for (const code of ["02004", "50003"])
    await assert.rejects(
      () =>
        new OPayPayments(config, async () =>
          Response.json({ code, message: config.OPAY_SECRET_KEY }),
        ).initialize(input),
      (error) => {
        assert.ok(error instanceof Error);
        assert.ok(!error.message.includes(config.OPAY_SECRET_KEY!));
        assert.equal((error as { ambiguous?: boolean }).ambiguous, true);
        return true;
      },
    );
});

function fixture(t: TestContext) {
  const market = new Marketplace(new Store(":memory:"), true);
  t.after(() => market.store.close());
  const state = {
    reference: "",
    amount: 0,
    status: "SUCCESS",
    orderNo: "OPAY-100",
    createCalls: 0,
    verifyCalls: 0,
    amountOffset: 0,
    interrupt: false,
  };
  const fetcher: ServiceFetch = async (url, init) => {
    const body = JSON.parse(init.body as string);
    if (url.endsWith("/create")) {
      state.reference = body.reference;
      state.amount = body.amount.total;
      state.createCalls++;
      if (state.interrupt) throw Error("unit connection lost");
      return Response.json(response(body.reference, body.amount.total));
    }
    if (url.endsWith("/status")) {
      state.verifyCalls++;
      return Response.json(
        response(
          state.reference,
          state.amount + state.amountOffset,
          state.status,
          { orderNo: state.orderNo },
        ),
      );
    }
    throw Error("Unexpected unit provider request");
  };
  const settings = { ...config },
    coordinator = new ServiceCoordinator(
      market,
      new Providers(settings, fetcher),
    );
  const buyer = market.user("david"),
    variant = market.product("piece-1-1").variants.find((v) => v.size === "L")!;
  market.execute(buyer, {
    action: "addBag",
    items: [{ variantId: variant.id, quantity: 1 }],
  });
  const orderId = market.execute(buyer, {
    action: "checkout",
    key: "opay-unit-order",
    city: "Lagos",
    address: "17 Synthetic Example Street, Yaba",
    deliveryMode: "consolidated",
  }).id!;
  return { market, buyer, orderId, coordinator, state, settings, fetcher };
}

test("OPay orders pin their provider and settle once after server verification", async (t) => {
  const f = fixture(t),
    started = await f.coordinator.startPayment(f.buyer, f.orderId);
  assert.equal(started.provider, "opay");
  assert.equal(f.market.order(f.orderId).paymentProvider, "opay-test");
  assert.equal(f.market.order(f.orderId).status, "awaiting_payment");
  await f.coordinator.startPayment(f.buyer, f.orderId);
  assert.equal(f.state.createCalls, 1);
  assert.throws(
    () =>
      f.market.execute(f.buyer, {
        action: "payment",
        orderId: f.orderId,
        eventId: "forged-client-success",
        result: "success",
      }),
    /hosted checkout/,
  );
  f.settings.OUTFYND_PAYMENT_PROVIDER = "paystack";
  await f.coordinator.checkPayment(f.buyer, f.orderId);
  assert.equal(f.market.order(f.orderId).status, "paid");
  const count = f.market.store.all("SELECT * FROM ledger").length;
  await f.coordinator.checkPayment(f.buyer, f.orderId);
  assert.equal(f.market.store.all("SELECT * FROM ledger").length, count);
  assert.equal(f.state.verifyCalls, 1);
});

test("OPay callback events are provider-bound, deduplicated and rechecked before fulfilment", async (t) => {
  const f = fixture(t);
  await f.coordinator.startPayment(f.buyer, f.orderId);
  const event = {
    event: "transaction-status",
    data: { reference: f.state.reference, id: "OPAY-100:SUCCESS:payment" },
  };
  assert.equal(
    f.coordinator.enqueueEvent("paystack", {
      ...event,
      event: "charge.success",
    }).queued,
    false,
  );
  assert.equal(f.coordinator.enqueueEvent("opay", event).queued, true);
  assert.equal(f.coordinator.enqueueEvent("opay", event).queued, false);
  assert.equal(f.market.order(f.orderId).status, "awaiting_payment");
  await f.coordinator.processEvents();
  assert.equal(f.market.order(f.orderId).status, "paid");
  assert.equal(f.state.verifyCalls, 1);
});

test("OPay amount/order mismatches never release fulfilment", async (t) => {
  const f = fixture(t);
  await f.coordinator.startPayment(f.buyer, f.orderId);
  f.state.amountOffset = 100;
  assert.equal(
    (await f.coordinator.checkPayment(f.buyer, f.orderId)).status,
    "review",
  );
  f.state.amountOffset = 0;
  f.state.orderNo = "OPAY-other";
  assert.equal(
    (await f.coordinator.checkPayment(f.buyer, f.orderId)).status,
    "review",
  );
  assert.equal(f.market.order(f.orderId).packages.length, 0);
  assert.equal(f.market.store.all("SELECT * FROM ledger").length, 0);
});

test("OPay cannot reconcile another merchant account or fulfil an expired reservation", async (t) => {
  const f = fixture(t);
  await f.coordinator.startPayment(f.buyer, f.orderId);
  f.settings.OPAY_MERCHANT_ID = "256600000000002";
  assert.equal(
    (await f.coordinator.checkPayment(f.buyer, f.orderId)).status,
    "review",
  );
  assert.equal(f.state.verifyCalls, 0);
  f.settings.OPAY_MERCHANT_ID = config.OPAY_MERCHANT_ID;
  f.market.execute(f.market.user("admin"), {
    action: "advanceClock",
    hours: 1,
  });
  assert.equal(
    (await f.coordinator.checkPayment(f.buyer, f.orderId)).status,
    "review",
  );
  assert.equal(f.market.order(f.orderId).packages.length, 0);
});

test("interrupted OPay creation is reconciled without initiating another checkout", async (t) => {
  const f = fixture(t);
  f.state.interrupt = true;
  await assert.rejects(
    () => f.coordinator.startPayment(f.buyer, f.orderId),
    /interrupted/,
  );
  assert.equal(
    (await f.coordinator.startPayment(f.buyer, f.orderId)).status,
    "review",
  );
  assert.equal(f.state.createCalls, 1);
  await f.coordinator.checkPayment(f.buyer, f.orderId);
  assert.equal(f.market.order(f.orderId).status, "paid");
});

test("migration preserves existing pending Paystack operations and pins their provider", () => {
  const dir = mkdtempSync(resolve(tmpdir(), "outfynd-provider-migration-")),
    path = resolve(dir, "market.sqlite");
  try {
    const old = new DatabaseSync(path),
      folder = resolve(rootDir, "packages/domain/migrations");
    for (const name of readdirSync(folder)
      .filter((name) => /^00[1-7]_/.test(name))
      .sort())
      old.exec(readFileSync(resolve(folder, name), "utf8"));
    old
      .prepare("INSERT INTO users VALUES(?,?,?,?,?)")
      .run("owner", "owner@example.test", "unit-password", "buyer", "{}");
    old
      .prepare(
        "INSERT INTO service_operations VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        "legacy-payment",
        "owner",
        "payment",
        "legacy-order",
        "test",
        "legacy-key",
        "fingerprint",
        "pending",
        "legacy-ref",
        '{"amount":100}',
        null,
        "2026-12-24",
        "2026-12-24",
      );
    for (let version = 2; version <= 7; version++)
      old
        .prepare("INSERT OR IGNORE INTO migrations VALUES(?,?)")
        .run(version, "2026-12-24");
    old.close();
    const upgraded = new Store(path);
    try {
      const record = upgraded.get<{
        reference: string;
        status: string;
        payment_provider: string;
      }>(
        "SELECT reference,status,payment_provider FROM service_operations WHERE id='legacy-payment'",
      )!;
      assert.equal(record.reference, "legacy-ref");
      assert.equal(record.status, "pending");
      assert.equal(record.payment_provider, "paystack");
    } finally {
      upgraded.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
