import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import { exchangeRate } from "../packages/domain/src/exchange-rates";
import {
  countryCodes,
  settingsForCountry,
  detectCountry,
  convertMinor,
  parseMajor,
  regionalFormat,
  localDateInput,
  localDateToISO,
} from "../packages/domain/src/international";
process.env.OUTFYND_MODE = "demo";

test("countries choose local currencies and use device/edge location without a fixed launch city", () => {
  assert.ok(countryCodes.length >= 240);
  for (const [country, currency] of [
    ["US", "USD"],
    ["GB", "GBP"],
    ["NG", "NGN"],
    ["DE", "EUR"],
    ["JP", "JPY"],
    ["KW", "KWD"],
    ["GH", "GHS"],
    ["IN", "INR"],
  ])
    assert.equal(settingsForCountry(country).currency, currency);
  assert.equal(detectCountry(["en-US"], "Europe/Berlin"), "DE");
  assert.equal(detectCountry(["en-US"], "Africa/Lagos"), "NG");
  assert.equal(detectCountry(["en-US"], "America/New_York", "GB"), "GB");
  assert.equal(detectCountry(["ja-JP"], "UTC"), "JP");
  assert.equal(detectCountry(["en-US"], "Europe/Kyiv"), "UA");
});
test("currency conversion uses integer minor units including zero- and three-decimal currencies", () => {
  assert.equal(convertMinor(100000, "NGN", "USD", 0.001), 100);
  assert.equal(convertMinor(100, "USD", "NGN", 0.001, true), 100000);
  assert.equal(convertMinor(100000, "NGN", "JPY", 0.1), 100);
  assert.equal(convertMinor(100000, "NGN", "KWD", 0.0002), 200);
  assert.equal(parseMajor("1.234", "KWD"), 1234);
  assert.equal(parseMajor("123", "JPY"), 123);
  assert.throws(() => parseMajor("123.5", "JPY"));
  assert.throws(() => parseMajor("1e9", "USD"));
  assert.throws(() => convertMinor(1.5, "NGN", "USD", 0.01));
  assert.throws(() => convertMinor(100, "NGN", "USD", 0));
  const regional = regionalFormat(settingsForCountry("US"), {
    base: "NGN",
    quote: "USD",
    rate: 0.001,
    date: "2026-12-24",
    fetchedAt: "2026-12-24T00:00:00Z",
  });
  assert.equal(regional.money(3500000), "≈ $35.00");
  assert.equal(regional.parsePrice("35"), 3500000);
  assert.equal(regional.priceInput(3500001), "35");
  const fallback = regionalFormat(settingsForCountry("US"));
  assert.equal(fallback.currency, "NGN");
  assert.equal(fallback.converted, false);
  assert.equal(fallback.parsePrice("35000"), 3500000);
});
test("local deadlines round-trip through UTC and reject missing or ambiguous daylight-saving times", () => {
  assert.equal(
    localDateInput("2026-12-24T15:00:00Z", "Asia/Tokyo"),
    "2026-12-25T00:00",
  );
  assert.equal(
    localDateToISO("2026-12-25T00:00", "Asia/Tokyo"),
    "2026-12-24T15:00:00.000Z",
  );
  assert.throws(
    () => localDateToISO("2026-03-08T02:30", "America/New_York"),
    /does not exist/,
  );
  assert.throws(
    () => localDateToISO("2026-11-01T01:30", "America/New_York"),
    /occurs twice/,
  );
  assert.throws(
    () => localDateToISO("2026-04-05T01:45", "Australia/Lord_Howe"),
    /occurs twice/,
  );
});
test("reference rates are cached and bounded; failed refreshes never invent exchange rates", async () => {
  const store = new Store(":memory:");
  let calls = 0;
  const fetcher = (async () => {
    calls++;
    return Response.json([
      { date: "2026-12-24", base: "NGN", quote: "USD", rate: 0.001 },
    ]);
  }) as typeof fetch;
  try {
    const date = new Date("2026-12-24T10:00:00Z");
    const [first, second] = await Promise.all([
      exchangeRate(store, "USD", fetcher, date),
      exchangeRate(store, "USD", fetcher, date),
    ]);
    assert.equal(calls, 1);
    assert.equal(first?.rate, 0.001);
    assert.deepEqual(first, second);
    await exchangeRate(store, "USD", fetcher, new Date("2026-12-24T11:00:00Z"));
    assert.equal(calls, 1);
    const failed = (async () => {
      calls++;
      throw new Error("offline");
    }) as typeof fetch;
    assert.equal(
      (
        await exchangeRate(
          store,
          "USD",
          failed,
          new Date("2026-12-25T11:00:00Z"),
        )
      )?.stale,
      true,
    );
    assert.equal(
      await exchangeRate(
        store,
        "USD",
        failed,
        new Date("2027-01-02T11:00:00Z"),
      ),
      null,
    );
    assert.equal(await exchangeRate(store, "EUR", failed, date), null);
    assert.equal((await exchangeRate(store, "NGN", failed, date))?.rate, 1);
    await assert.rejects(exchangeRate(store, "BAD", fetcher, date));
  } finally {
    store.close();
  }
});
test("accounts accept worldwide cities and countries; existing amounts remain unchanged", () => {
  const market = new Marketplace(new Store(":memory:"), true);
  try {
    const result = market.execute(null, {
      action: "signUp",
      name: "Universal Shopper",
      email: "universal@example.test",
      password: "Universal-passphrase-2026",
      country: "JP",
      city: "横浜市",
    });
    const user = market.actor(result.session)!;
    assert.equal(user.country, "JP");
    assert.equal(user.city, "横浜市");
    market.execute(user, {
      action: "profile",
      name: user.name,
      city: "京都市",
      country: "JP",
      preferences: "",
      measurements: "",
    });
    assert.equal(market.user(user.id).city, "京都市");
    assert.equal(market.product("piece-1-1").price, 3500000);
    assert.equal(market.product("piece-1-1").currency, "NGN");
    assert.throws(
      () =>
        market.execute(null, {
          action: "signUp",
          name: "Invalid",
          email: "invalid@example.test",
          password: "Universal-passphrase-2026",
          country: "XX",
          city: "Anywhere",
        }),
      /country/,
    );
    const buyer = market.user("david"),
      variant = market
        .product("piece-1-3")
        .variants.find((v) => v.size === "W34 / L32")!;
    market.execute(buyer, {
      action: "addBag",
      items: [{ variantId: variant.id, quantity: 1 }],
    });
    assert.throws(
      () =>
        market.execute(buyer, {
          action: "checkout",
          key: "cross-border",
          country: "US",
          city: "New York",
          address: "17 Example Street, New York",
          deliveryMode: "consolidated",
        }),
      /cross-border/,
    );
    assert.equal(
      market.product("piece-1-3").variants.find((v) => v.id === variant.id)!
        .reserved,
      0,
    );
    const order = market.execute(buyer, {
      action: "checkout",
      key: "domestic",
      country: "NG",
      city: "Abuja",
      address: "17 Example Street, Abuja",
      deliveryMode: "consolidated",
    });
    assert.equal(market.order(order.id!).country, "NG");
    assert.equal(market.order(order.id!).currency, "NGN");
    assert.equal(market.order(order.id!).subtotal, 3000000);
  } finally {
    market.store.close();
  }
});
test("country metadata migration preserves old paid orders and every ledger entry", () => {
  const folder = mkdtempSync(join(tmpdir(), "outfynd-international-"));
  const file = join(folder, "legacy.sqlite");
  let store = new Store(file);
  try {
    const market = new Marketplace(store, true),
      buyer = market.user("david");
    market.execute(buyer, {
      action: "addBag",
      items: [
        {
          variantId: market
            .product("piece-1-3")
            .variants.find((v) => v.size === "W34 / L32")!.id,
          quantity: 1,
        },
      ],
    });
    const { id } = market.execute(buyer, {
      action: "checkout",
      key: "legacy-international",
      city: "Lagos",
      address: "17 Example Street, Lagos",
      deliveryMode: "consolidated",
    });
    market.execute(buyer, {
      action: "payment",
      orderId: id!,
      eventId: "legacy-payment",
      result: "success",
    });
    const total = market.order(id!).total,
      journal = store.all("SELECT * FROM ledger ORDER BY rowid");
    store.run("DELETE FROM migrations WHERE version=9");
    for (const table of [
      "users",
      "vendors",
      "products",
      "looks",
      "requests",
      "orders",
    ])
      store.run(
        `UPDATE ${table} SET data=json_remove(data,'$.country','$.currency')`,
      );
    store.close();
    store = new Store(file);
    const upgraded = new Marketplace(store, true);
    assert.equal(upgraded.order(id!).total, total);
    assert.equal(upgraded.order(id!).status, "paid");
    assert.equal(upgraded.order(id!).currency, "NGN");
    assert.equal(upgraded.order(id!).country, "NG");
    assert.deepEqual(store.all("SELECT * FROM ledger ORDER BY rowid"), journal);
  } finally {
    store.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
