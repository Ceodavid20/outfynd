import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import {
  executeForPortal,
  portalBootstrap,
} from "../packages/domain/src/portals";
import {
  deliveryAddressText,
  type AddressInput,
  type DeliveryAddress,
} from "../packages/domain/src/addresses";

process.env.OUTFYND_MODE = "demo";
process.env.OUTFYND_SERVICES_ENV = "off";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => m.store.close());
const fields: AddressInput = {
  label: "Home",
  recipient: "Zoë Example",
  country: "NG",
  city: "Lagos",
  address: "17 Example Street\nApartment 3",
  region: "",
  postalCode: "",
};
function save(extra: object = {}, user = "david") {
  return m.execute(m.user(user), { action: "saveAddress", ...fields, ...extra })
    .address!;
}
function bag() {
  m.execute(m.user("david"), {
    action: "addBag",
    items: [
      {
        variantId: m.product("piece-1-1").variants.find((v) => v.size === "L")!
          .id,
        quantity: 1,
      },
    ],
  });
}
function checkout(address: DeliveryAddress, extra: object = {}) {
  return m.execute(m.user("david"), {
    action: "checkout",
    key: "saved-address-order",
    city: "Tampered city",
    country: "US",
    address: "Tampered address",
    deliveryMode: "consolidated",
    savedAddressId: address.id,
    addressVersion: address.version,
    ...extra,
  }).id!;
}
const rate = {
  base: "NGN",
  quote: "USD",
  rate: 0.001,
  date: new Date().toISOString().slice(0, 10),
  fetchedAt: new Date().toISOString(),
};

test("worldwide delivery addresses preserve Unicode, line breaks and optional regional fields", () => {
  const a = save({
    country: "CA",
    city: " Montréal ",
    region: "Québec",
    postalCode: "H2Y 1C6",
    address: "  25 Rue Exemple\nAppartement 4  ",
    ownerId: "amaka",
    isDefault: false,
  });
  assert.equal(a.city, "Montréal");
  assert.equal(a.address, "25 Rue Exemple\nAppartement 4");
  assert.equal(a.postalCode, "H2Y 1C6");
  assert.equal(a.isDefault, true);
  assert.equal(a.version, 1);
  const japan = save({
    label: "東京",
    recipient: "山田 花子",
    country: "JP",
    city: "東京都",
    address: "千代田区丸の内1丁目",
    region: "",
    postalCode: "",
  });
  assert.equal(japan.isDefault, false);
  assert.equal(m.bootstrap(m.user("david")).addresses.length, 2);
  assert.equal(save({ label: "Family", recipient: "李" }).recipient, "李");
  assert.deepEqual(m.bootstrap(m.user("amaka")).addresses, []);
  const audit = JSON.stringify(m.bootstrap(m.user("admin")).audit);
  assert.ok(!audit.includes(a.address));
  assert.ok(!audit.includes(a.recipient));
});

test("address books and every mutation are owner-only across guest, shopper and business roles", () => {
  const a = save();
  for (const user of [
    "amaka",
    "creator-1",
    "vendor-lagos",
    "admin",
    "support",
    "rider",
    "hub",
  ]) {
    assert.deepEqual(m.bootstrap(m.user(user)).addresses, []);
    for (const command of [
      { action: "saveAddress", ...fields, id: a.id, version: a.version },
      { action: "defaultAddress", id: a.id, version: a.version },
      { action: "deleteAddress", id: a.id, version: a.version },
    ])
      assert.throws(
        () => m.execute(m.user(user), command),
        /not found|workspace/,
      );
  }
  assert.deepEqual(m.bootstrap(null).addresses, []);
  assert.throws(
    () => m.execute(null, { action: "saveAddress", ...fields }),
    /Sign in/,
  );
  assert.throws(
    () =>
      executeForPortal(
        m,
        m.user("vendor-lagos"),
        { action: "saveAddress", ...fields },
        "seller",
      ),
    /website/,
  );
  assert.deepEqual(portalBootstrap(m, m.user("admin"), "seller").addresses, []);
  assert.equal(save({ label: "Creator place" }, "creator-1").isDefault, true);
});

test("defaults stay unique and stale changes never overwrite newer address details", () => {
  const first = save();
  const second = save({ label: "Work" });
  m.execute(m.user("david"), {
    action: "defaultAddress",
    id: second.id,
    version: second.version,
  });
  let addresses = m.bootstrap(m.user("david")).addresses;
  assert.equal(addresses.filter((a) => a.isDefault).length, 1);
  assert.equal(addresses[0].id, second.id);
  assert.equal(addresses[0].version, 1);
  const updated = save({
    id: second.id,
    version: second.version,
    label: "New work",
    address: "22 Updated Example Road",
  });
  assert.equal(updated.version, 2);
  assert.throws(
    () => save({ id: second.id, version: second.version, makeDefault: true }),
    /changed/,
  );
  assert.throws(
    () =>
      m.execute(m.user("david"), {
        action: "deleteAddress",
        id: second.id,
        version: 1,
      }),
    /changed/,
  );
  assert.throws(
    () =>
      m.execute(m.user("david"), {
        action: "defaultAddress",
        id: second.id,
        version: 1,
      }),
    /changed/,
  );
  m.execute(m.user("david"), {
    action: "deleteAddress",
    id: updated.id,
    version: updated.version,
  });
  addresses = m.bootstrap(m.user("david")).addresses;
  assert.equal(addresses[0].id, first.id);
  assert.equal(addresses[0].isDefault, true);
  m.execute(m.user("david"), {
    action: "deleteAddress",
    id: first.id,
    version: first.version,
  });
  assert.equal(save().isDefault, true);
});

test("bounded address books validate private text without country-specific postal assumptions", () => {
  for (const extra of [
    { country: "INVALID" },
    { label: " " },
    { recipient: " " },
    { city: "City\u0000" },
    { address: "A\u0000B" },
    { postalCode: "X".repeat(25) },
  ])
    assert.throws(() => save(extra));
  for (let i = 0; i < 10; i++) save({ label: "Place " + i });
  assert.throws(() => save(), /up to 10/);
  assert.equal(m.bootstrap(m.user("david")).addresses.length, 10);
});

test("checkout uses the saved address on the server and orders retain it after edit or removal", () => {
  const a = save({ region: "Example region", postalCode: "AB 12" });
  bag();
  const id = checkout(a);
  const o = m.order(id);
  assert.equal(o.country, "NG");
  assert.equal(o.city, "Lagos");
  assert.equal(o.address, deliveryAddressText(a));
  assert.equal(o.total, 4150000);
  const edited = save({
    id: a.id,
    version: a.version,
    address: "52 New Example Lane",
  });
  m.execute(m.user("david"), {
    action: "deleteAddress",
    id: edited.id,
    version: edited.version,
  });
  assert.equal(checkout(a), id);
  assert.equal(m.order(id).address, o.address);
  assert.throws(() => checkout(a, { key: "deleted-address" }), /not found/);
  assert.equal(
    m.bootstrap(m.user("vendor-lagos")).orders.find((order) => order.id === id)
      ?.address,
    undefined,
  );
});

test("saved address country, owner and version cannot be bypassed at checkout", () => {
  bag();
  const canada = save({ country: "CA", city: "Montréal" });
  assert.throws(
    () => checkout(canada, { country: "NG", city: "Lagos" }),
    /cross-border/,
  );
  const other = save({}, "amaka");
  assert.throws(() => checkout(other), /not found/);
  const a = save();
  save({ id: a.id, version: a.version, city: "Abuja" });
  assert.throws(() => checkout(a), /changed/);
  assert.throws(
    () => checkout(a, { addressVersion: undefined }),
    /current version/,
  );
  assert.equal(m.store.all("SELECT * FROM orders").length, 0);
  assert.equal(m.store.all("SELECT * FROM reservations").length, 0);
});

test("native currency quotes bind the saved address and require reconfirmation after edits", () => {
  bag();
  const first = save();
  const second = save({ label: "Work" });
  const q = m.createCheckoutQuote(
    m.user("david"),
    {
      currency: "USD",
      country: "US",
      city: "Tampered city",
      deliveryMode: "consolidated",
      savedAddressId: first.id,
      addressVersion: first.version,
    },
    rate,
  );
  assert.equal(q.country, "NG");
  assert.equal(q.city, "Lagos");
  assert.throws(
    () => checkout(second, { billingCurrency: "USD", quoteId: q.id }),
    /changed/,
  );
  const updated = save({
    id: first.id,
    version: first.version,
    address: "99 Revised Example Road",
  });
  assert.throws(
    () => checkout(first, { billingCurrency: "USD", quoteId: q.id }),
    /changed/,
  );
  assert.throws(
    () => checkout(updated, { billingCurrency: "USD", quoteId: q.id }),
    /changed/,
  );
  const fresh = m.createCheckoutQuote(
    m.user("david"),
    {
      currency: "USD",
      country: "NG",
      city: "Lagos",
      deliveryMode: "consolidated",
      savedAddressId: updated.id,
      addressVersion: updated.version,
    },
    rate,
  );
  assert.equal(
    m.order(checkout(updated, { billingCurrency: "USD", quoteId: fresh.id }))
      .billing?.total,
    fresh.total,
  );
});

test("the address migration preserves existing paid orders and append-only journals", () => {
  const folder = mkdtempSync(join(tmpdir(), "outfynd-addresses-"));
  let store: Store | undefined;
  try {
    const path = join(folder, "old.sqlite");
    store = new Store(path);
    const old = new Marketplace(store, true);
    old.execute(old.user("david"), {
      action: "addBag",
      items: [
        { variantId: old.product("piece-1-1").variants[0].id, quantity: 1 },
      ],
    });
    const id = old.execute(old.user("david"), {
      action: "checkout",
      key: "old-order",
      country: "NG",
      city: "Lagos",
      address: "17 Original Example Street",
      deliveryMode: "consolidated",
    }).id!;
    old.execute(old.user("david"), {
      action: "payment",
      orderId: id,
      eventId: "old-payment",
      result: "success",
    });
    const order = store.get("SELECT * FROM orders WHERE id=?", id);
    const ledger = store.all("SELECT * FROM ledger ORDER BY id");
    store.db.exec(
      "DROP TABLE delivery_addresses; DELETE FROM migrations WHERE version=11;",
    );
    store.close();
    store = new Store(path);
    assert.deepEqual(store.get("SELECT * FROM orders WHERE id=?", id), order);
    assert.deepEqual(store.all("SELECT * FROM ledger ORDER BY id"), ledger);
    assert.equal(store.all("SELECT * FROM delivery_addresses").length, 0);
  } finally {
    store?.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
