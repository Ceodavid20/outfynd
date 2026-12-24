import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  Providers,
  verifiedSignature,
  type ServiceFetch,
} from "../packages/domain/src/services/providers";
import {
  requireService,
  serviceReadiness,
  serviceOrigin,
  type ServiceConfig,
} from "../packages/domain/src/services/config";
import { serviceActionAllowed } from "../packages/domain/src/services/commands";

const config: ServiceConfig = {
  OUTFYND_PAYMENT_PROVIDER: "paystack",
  OUTFYND_SERVICES_ENV: "test",
  OUTFYND_ORIGIN: "http://127.0.0.1:3000",
  PAYSTACK_SECRET_KEY: "sk_test_outfynd_unit_test",
  DOJAH_APP_ID: "unit-app",
  DOJAH_SECRET_KEY: "unit-dojah-secret",
  RESEND_API_KEY: "unit-resend-secret",
  OUTFYND_EMAIL_FROM: "Outfynd <tests@example.test>",
  TERMII_API_KEY: "unit-termii-secret",
  TERMII_BASE_URL: "https://api.ng.termii.com",
  TERMII_SENDER_ID: "Outfynd",
  OUTFYND_TEST_SMS_TO: "+2348000000000",
  SHIPBUBBLE_API_KEY: "sb_sandbox_unit",
  SHIPBUBBLE_TEST_KEY_CONFIRMED: "true",
};
const reply = (value: unknown) => Response.json(value);

test("external connections default off and production activation remains blocked", async () => {
  assert.ok(serviceReadiness({}).every((service) => !service.available));
  assert.ok(
    serviceReadiness({ ...config, OUTFYND_SERVICES_ENV: "live" }).every(
      (service) => !service.available,
    ),
  );
  assert.throws(
    () =>
      requireService("payments", {
        ...config,
        PAYSTACK_SECRET_KEY: "sk_live_unit",
      }),
    /test secret/,
  );
  assert.throws(
    () =>
      requireService("delivery", {
        ...config,
        SHIPBUBBLE_API_KEY: "sb_prod_unit",
      }),
    /sandbox API/,
  );
  assert.throws(
    () => requireService("sms", { ...config, OUTFYND_TEST_SMS_TO: undefined }),
    /test recipient/,
  );
  let calls = 0;
  const providers = new Providers({}, async () => {
    calls++;
    return reply({});
  });
  await assert.rejects(
    () => providers.verifyPayment("reference"),
    /switched off/,
  );
  assert.equal(calls, 0);
  const status = JSON.stringify(serviceReadiness(config));
  for (const key of [
    "PAYSTACK_SECRET_KEY",
    "DOJAH_SECRET_KEY",
    "RESEND_API_KEY",
    "TERMII_API_KEY",
    "SHIPBUBBLE_API_KEY",
  ])
    assert.ok(!status.includes(config[key]!));
});

test("hosted checkout uses server kobo, a bound reference and the approved return origin", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const providers = new Providers(config, async (url, init) => {
    calls.push({ url, init });
    return reply({
      status: true,
      data: {
        reference: "order-ref",
        authorization_url: "https://checkout.paystack.com/unit-code",
        access_code: "unit-code",
      },
    });
  });
  const result = await providers.initializePayment({
    reference: "order-ref",
    orderId: "order-one",
    amount: 1234567,
    email: "buyer@example.test",
  });
  assert.equal(result.url, "https://checkout.paystack.com/unit-code");
  const body = JSON.parse(calls[0].init.body as string);
  assert.equal(body.amount, 1234567);
  assert.equal(body.currency, "NGN");
  assert.equal(
    body.callback_url,
    "http://127.0.0.1:3000/orders/order-one?payment_return=1",
  );
  assert.equal(body.reference, "order-ref");
  assert.equal(
    (calls[0].init.headers as Record<string, string>).Authorization,
    "Bearer " + config.PAYSTACK_SECRET_KEY,
  );
  assert.throws(
    () =>
      serviceOrigin({ ...config, OUTFYND_ORIGIN: "http://public.example.com" }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      serviceOrigin({
        ...config,
        OUTFYND_ORIGIN: "https://example.com/redirect",
      }),
    /origin/,
  );
});

test("payment redirects and mismatched provider environments fail closed", async () => {
  assert.throws(
    () => serviceOrigin({ ...config, OUTFYND_ORIGIN: "ftp://127.0.0.1" }),
    /HTTPS/,
  );
  for (const authorization_url of [
    "https://checkout.paystack.com.evil.example/code",
    "https://checkout.paystack.com:8443/code",
    "javascript:alert(1)",
    "https://attacker@checkout.paystack.com/code",
  ]) {
    const providers = new Providers(config, async () =>
      reply({
        status: true,
        data: { reference: "ref", authorization_url, access_code: "code" },
      }),
    );
    await assert.rejects(() =>
      providers.initializePayment({
        reference: "ref",
        orderId: "one",
        amount: 100,
        email: "buyer@example.test",
      }),
    );
  }
  for (const overrides of [
    { domain: "live" },
    { currency: "USD" },
    { amount: 1.5 },
  ]) {
    const providers = new Providers(config, async () =>
      reply({
        status: true,
        data: {
          id: 100,
          reference: "ref",
          status: "success",
          amount: 100,
          currency: "NGN",
          domain: "test",
          ...overrides,
        },
      }),
    );
    await assert.rejects(
      () => providers.verifyPayment("ref"),
      /unexpected response/,
    );
  }
});

test("webhook signatures use exact raw bytes and reject altered or malformed values", () => {
  const raw = '{"event":"charge.success","data":{"id":1}}';
  for (const algorithm of ["sha256", "sha512"] as const) {
    const signature = createHmac(algorithm, "unit-secret")
      .update(raw)
      .digest("hex");
    assert.equal(
      verifiedSignature(raw, signature, "unit-secret", algorithm),
      true,
    );
    assert.equal(
      verifiedSignature(raw + " ", signature, "unit-secret", algorithm),
      false,
    );
    for (const malformed of [
      null,
      "",
      "zz",
      signature.slice(1),
      signature + "0",
    ])
      assert.equal(
        verifiedSignature(raw, malformed, "unit-secret", algorithm),
        false,
      );
  }
});

test("Dojah completion requires both ID and selfie checks and returns only a summary", async () => {
  for (const [status, idPassed, selfiePassed, passed] of [
    ["Pending", true, true, false],
    ["Completed", true, false, false],
    ["Completed", false, true, false],
    ["Completed", true, true, true],
  ] as const) {
    const providers = new Providers(config, async (url) => {
      assert.ok(url.startsWith("https://sandbox.dojah.io/"));
      return reply({
        reference_id: "DJ-unit",
        verification_status: status,
        data: {
          id: {
            status: idPassed,
            data: { document_number: "sensitive-unit-value" },
          },
          selfie: {
            status: selfiePassed,
            data: { selfie_url: "private-image" },
          },
        },
      });
    });
    const result = await providers.verifyIdentity("DJ-unit");
    assert.equal(result.passed, passed);
    assert.ok(!JSON.stringify(result).includes("sensitive-unit-value"));
    assert.ok(!JSON.stringify(result).includes("private-image"));
  }
});

test("Resend accepts a fixed test recipient and keeps an idempotency key", async () => {
  let calls = 0;
  const providers = new Providers(config, async (url, init) => {
    calls++;
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(
      (init.headers as Record<string, string>)["Idempotency-Key"],
      "email-unit-key",
    );
    const body = JSON.parse(init.body as string);
    assert.deepEqual(body.to, ["delivered@resend.dev"]);
    assert.equal(body.text, "Connection test");
    return reply({ id: "email-unit" });
  });
  assert.equal(
    (
      await providers.sendEmail({
        to: "delivered@resend.dev",
        subject: "Unit test",
        text: "Connection test",
        key: "email-unit-key",
      })
    ).status,
    "accepted",
  );
  await assert.rejects(
    () =>
      providers.sendEmail({
        to: "someone@example.test",
        subject: "Unit test",
        text: "Connection test",
        key: "other-key",
      }),
    /configured test recipient/,
  );
  assert.equal(calls, 1);
});

test("Termii uses the approved transactional route and restricts destinations and API hosts", async () => {
  let calls = 0;
  const fetcher: ServiceFetch = async (url, init) => {
    calls++;
    assert.equal(url, "https://api.ng.termii.com/api/sms/send");
    const body = JSON.parse(init.body as string);
    assert.equal(body.channel, "dnd");
    assert.equal(body.to, "2348000000000");
    return reply({ code: "ok", message_id: "sms-unit" });
  };
  await new Providers(config, fetcher).sendSMS({
    to: "+2348000000000",
    text: "Connection test",
  });
  await assert.rejects(
    () =>
      new Providers(config, fetcher).sendSMS({
        to: "+2348000000001",
        text: "Connection test",
      }),
    /configured test recipient/,
  );
  await assert.rejects(
    () =>
      new Providers(
        { ...config, TERMII_BASE_URL: "https://termii.com.evil.example" },
        fetcher,
      ).sendSMS({ to: "+2348000000000", text: "Connection test" }),
    /Termii origin/,
  );
  assert.equal(calls, 1);
});

test("carrier quotes convert NGN amounts exactly and exclude unsupported dropoff routes", async () => {
  const input = {
    senderAddressCode: 1,
    receiverAddressCode: 2,
    categoryId: 3,
    pickupDate: "2026-12-25",
    dimensions: { length: 20, width: 15, height: 10 },
    items: [
      { name: "Jacket", weightKg: 0.65, unitAmount: 351234, quantity: 2 },
    ],
  };
  const providers = new Providers(config, async (url, init) => {
    assert.equal(url, "https://api.shipbubble.com/v1/shipping/fetch_rates");
    const body = JSON.parse(init.body as string);
    assert.equal(body.package_items[0].unit_amount, "3512.34");
    assert.equal(body.reciever_address_code, 2);
    const courier = {
      courier_id: "unit",
      courier_name: "Unit carrier",
      service_code: "unit-service",
      total: 12451.04,
      rate_card_amount: 12451.04,
      currency: "NGN",
      rate_card_currency: "NGN",
      service_type: "pickup",
    };
    return reply({
      status: "success",
      data: {
        request_token: "quote-token",
        couriers: [
          courier,
          { ...courier, courier_id: "drop", service_type: "dropoff" },
        ],
      },
    });
  });
  const quote = await providers.quoteDelivery(input);
  assert.equal(quote.rates.length, 1);
  assert.equal(quote.rates[0].amount, 1245104);
  const invalid = new Providers(config, async () =>
    reply({
      status: "success",
      data: {
        request_token: "token",
        couriers: [
          {
            courier_id: "unit",
            courier_name: "Unit carrier",
            service_code: "unit",
            total: 1.234,
            rate_card_amount: 1.234,
            currency: "NGN",
            rate_card_currency: "NGN",
            service_type: "pickup",
          },
        ],
      },
    }),
  );
  await assert.rejects(() => invalid.quoteDelivery(input), /precision/);
});

test("provider errors and interrupted requests never return provider payloads or keys", async () => {
  for (const fetcher of [
    async () =>
      new Response("secret upstream payload " + config.PAYSTACK_SECRET_KEY, {
        status: 500,
      }),
    async () => {
      throw new Error("Failed " + config.PAYSTACK_SECRET_KEY);
    },
  ]) {
    const providers = new Providers(config, fetcher);
    await assert.rejects(
      () => providers.verifyPayment("unit"),
      (error) => {
        assert.ok(error instanceof Error);
        assert.ok(!error.message.includes(config.PAYSTACK_SECRET_KEY!));
        return true;
      },
    );
  }
});

test("shopper and seller service commands have separate portal boundaries", () => {
  assert.equal(serviceActionAllowed("shopper", "startPayment"), true);
  for (const action of [
    "startPayout",
    "setDestination",
    "testMessage",
    "startVerification",
    "quoteShipment",
    "bookShipment",
  ] as const)
    assert.equal(serviceActionAllowed("shopper", action), false);
  assert.equal(serviceActionAllowed("seller", "checkPayment"), false);
});
