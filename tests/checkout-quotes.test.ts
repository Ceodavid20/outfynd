import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import { orderBilling, type Command } from "../packages/domain/src/index";
import {
  convertMinor,
  type ExchangeRate,
} from "../packages/domain/src/international";
import { Providers } from "../packages/domain/src/services/providers";
import { ServiceCoordinator } from "../packages/domain/src/services/coordinator";

process.env.OUTFYND_MODE = "demo";
process.env.OUTFYND_SERVICES_ENV = "off";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
  m.execute(m.user("david"), {
    action: "addBag",
    items: [
      ["piece-1-1", "L"],
      ["piece-1-2", "M"],
      ["piece-1-3", "W34 / L32"],
      ["piece-1-4", "EU 42"],
    ].map(([id, size]) => ({
      variantId: m.product(id).variants.find((v) => v.size === size)!.id,
      quantity: 1,
      lookId: "look-1",
    })),
  });
});
afterEach(() => m.store.close());
const destination = {
  country: "NG",
  city: "Lagos",
  deliveryMode: "consolidated" as const,
};
const reference = (currency = "USD", rate = 0.001): ExchangeRate => ({
  base: "NGN",
  quote: currency,
  rate,
  date: new Date().toISOString().slice(0, 10),
  fetchedAt: new Date().toISOString(),
});
const quote = (currency = "USD", rate = 0.001) =>
  m.createCheckoutQuote(
    m.user("david"),
    { ...destination, currency },
    reference(currency, rate),
  );
const checkout = (extra: object = {}, user = "david") =>
  m.execute(m.user(user), {
    action: "checkout",
    key: "native-checkout",
    ...destination,
    address: "17 Example Street",
    ...extra,
  } as Command);

test("native demo billing freezes an exact quote and keeps ledger amounts in the source currency", () => {
  const q = quote();
  assert.equal(q.sourceTotal, 12450000);
  assert.equal(q.total, 12450);
  assert.equal(q.subtotal + q.delivery, q.total);
  assert.equal(m.store.all("SELECT * FROM reservations").length, 0);
  const command = {
    quoteId: q.id,
    billingCurrency: "USD",
    total: 1,
    rate: 99,
    billing: { total: 1 },
  };
  const id = checkout(command).id!;
  const o = m.order(id);
  assert.equal(o.total, 12450000);
  assert.equal(o.currency, "NGN");
  assert.equal(orderBilling(o).currency, "USD");
  assert.equal(orderBilling(o).total, 12450);
  assert.equal(o.billing!.rate, 0.001);
  assert.equal(checkout(command).id, id);
  assert.throws(
    () => checkout({ ...command, key: "different-checkout" }),
    /already been used/,
  );
  m.execute(m.user("david"), {
    action: "payment",
    orderId: id,
    eventId: "native-payment",
    result: "success",
  });
  assert.equal(m.order(id).status, "paid");
  assert.deepEqual(m.order(id).billing, o.billing);
  assert.equal(
    m.order(id).lines.reduce((sum, line) => sum + line.amount, 0),
    o.subtotal,
  );
});

test("checkout rejects missing, foreign-owner and mismatched quotes before reserving stock", () => {
  assert.throws(
    () => checkout({ billingCurrency: "USD" }),
    /review a checkout total/,
  );
  const q = quote();
  assert.throws(() => checkout({ quoteId: q.id }), /review a checkout total/);
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "JPY" }),
    /changed/,
  );
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD", city: "Abuja" }),
    /changed/,
  );
  assert.throws(
    () =>
      checkout({
        quoteId: q.id,
        billingCurrency: "USD",
        deliveryMode: "split",
      }),
    /changed/,
  );
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD", country: "US" }),
    /cross-border/,
  );
  m.execute(m.user("amaka"), {
    action: "addBag",
    items: [{ variantId: m.bag("david")[0].variantId, quantity: 1 }],
  });
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD" }, "amaka"),
    /not found/,
  );
  assert.equal(m.store.all("SELECT * FROM orders").length, 0);
  assert.equal(m.store.all("SELECT * FROM reservations").length, 0);
  assert.throws(
    () =>
      m.createCheckoutQuote(
        null,
        { ...destination, currency: "USD" },
        reference(),
      ),
    /Sign in/,
  );
  assert.throws(
    () =>
      m.createCheckoutQuote(
        m.user("admin"),
        { ...destination, currency: "USD" },
        reference(),
      ),
    /workspace/,
  );
});

test("a bag change or expired quote requires a fresh server total", () => {
  const q = quote();
  const bagItem = m.bag("david")[0];
  m.execute(m.user("david"), {
    action: "updateBag",
    id: bagItem.id,
    quantity: 2,
  });
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD" }),
    /changed/,
  );
  const fresh = quote();
  m.execute(m.user("admin"), { action: "advanceClock", hours: 1 });
  assert.throws(
    () => checkout({ quoteId: fresh.id, billingCurrency: "USD" }),
    /expired/,
  );
  assert.equal(m.store.all("SELECT * FROM reservations").length, 0);
});

test("failed stock reservation rolls back both the order and single-use quote consumption", () => {
  const q = quote();
  m.store.db.exec(
    "CREATE TRIGGER reject_stock BEFORE UPDATE OF reserved ON variants WHEN NEW.reserved > OLD.reserved BEGIN SELECT RAISE(ABORT, 'stock race'); END;",
  );
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD" }),
    /stock race/,
  );
  assert.equal(m.store.all("SELECT * FROM orders").length, 0);
  assert.equal(
    m.store.get<{ order_id: string | null }>(
      "SELECT order_id FROM checkout_quotes WHERE id=?",
      q.id,
    )!.order_id,
    null,
  );
  m.store.db.exec("DROP TRIGGER reject_stock");
  assert.ok(checkout({ quoteId: q.id, billingCurrency: "USD" }).id);
});

test("zero- and three-decimal quote totals round consistently without changing legacy orders", () => {
  for (const [currency, rate] of [
    ["JPY", 0.100003],
    ["KWD", 0.00020003],
  ] as const) {
    const q = quote(currency, rate);
    assert.equal(q.total, convertMinor(q.sourceTotal, "NGN", currency, rate));
    assert.equal(q.subtotal + q.delivery, q.total);
  }
  const id = checkout().id!;
  assert.equal(m.order(id).billing, undefined);
  assert.deepEqual(orderBilling(m.order(id)), {
    currency: "NGN",
    subtotal: 11800000,
    delivery: 650000,
    total: 12450000,
  });
});

test("quotes reject unsupported currencies and missing, stale or mismatched reference rates", () => {
  for (const currency of ["BTC", "INVALID"])
    assert.throws(() => quote(currency), /currency/);
  for (const value of [
    { ...reference(), quote: "JPY" },
    { ...reference(), base: "USD" },
    { ...reference(), rate: 0 },
    { ...reference(), rate: NaN },
    { ...reference(), date: "2000-01-01" },
  ])
    assert.throws(
      () =>
        m.createCheckoutQuote(
          m.user("david"),
          { ...destination, currency: "USD" },
          value,
        ),
      /recent matching/,
    );
  assert.equal(m.store.all("SELECT * FROM checkout_quotes").length, 0);
});

test("hosted payment refuses native demo currency before any provider request", async () => {
  const q = quote();
  const id = checkout({ quoteId: q.id, billingCurrency: "USD" }).id!;
  let calls = 0;
  const c = new ServiceCoordinator(
    m,
    new Providers({ OUTFYND_SERVICES_ENV: "off" }, async () => {
      calls++;
      throw new Error("unexpected provider call");
    }),
  );
  await assert.rejects(
    () => c.startPayment(m.user("david"), id),
    /billing currency/,
  );
  assert.equal(calls, 0);
});

test("approved seller price updates and accepted negotiation both invalidate old quotes", () => {
  const q = quote();
  const item = m.bag("david")[0];
  const variant = item.product.variants.find((v) => v.id === item.variantId)!;
  m.execute(m.user(m.vendor(item.product.vendorId).ownerId), {
    action: "stock",
    variantId: variant.id,
    stock: variant.stock,
    price: item.price + 1000,
  });
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD" }),
    /new price/,
  );
  m.execute(m.user("david"), { action: "approveBag" });
  assert.throws(
    () => checkout({ quoteId: q.id, billingCurrency: "USD" }),
    /changed/,
  );
  const updated = quote();
  m.execute(m.user("david"), { action: "negotiateBag", accept: true });
  assert.throws(
    () => checkout({ quoteId: updated.id, billingCurrency: "USD" }),
    /changed/,
  );
});

test("native reference checkout is blocked outside demo and when hosted payments become available", () => {
  const q = quote();
  m.demo = false;
  assert.throws(() => quote(), /only in the demo/);
  m.demo = true;
  const values = {
    OUTFYND_SERVICES_ENV: "test",
    OUTFYND_PAYMENT_PROVIDER: "paystack",
    PAYSTACK_SECRET_KEY: "sk_test_native_guard",
    OUTFYND_ORIGIN: "http://127.0.0.1:3000",
  };
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  try {
    Object.assign(process.env, values);
    assert.throws(() => quote(), /external payments to be off/);
    assert.throws(
      () => checkout({ quoteId: q.id, billingCurrency: "USD" }),
      /does not support/,
    );
    assert.equal(m.store.all("SELECT * FROM orders").length, 0);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
