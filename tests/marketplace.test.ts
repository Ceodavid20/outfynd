import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../packages/domain/src/database";
import { Marketplace, contactGuard } from "../packages/domain/src/service";
import {
  allocation,
  deliveryQuote,
  commandSchema,
  type Command,
} from "../packages/domain/src/index";
process.env.OUTFYND_MODE = "demo";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => m.store.close());
const act = (id: string, command: Command) => m.execute(m.user(id), command);
const variant = (pid: string, size: string) =>
  m.product(pid).variants.find((v) => v.size === size)!.id;
function fullBag(buyer = "david") {
  act(buyer, {
    action: "addBag",
    items: [
      ["piece-1-1", "L"],
      ["piece-1-2", "M"],
      ["piece-1-3", "W34 / L32"],
      ["piece-1-4", "EU 42"],
    ].map(([p, size]) => ({
      variantId: variant(p, size),
      quantity: 1,
      lookId: "look-1",
    })),
  });
}
function checkout(buyer = "david", key = "checkout-key") {
  return act(buyer, {
    action: "checkout",
    key,
    city: "Lagos",
    address: "17 Example Street, Yaba, Lagos",
    deliveryMode: "consolidated",
  }).id!;
}
function paidOrder() {
  fullBag();
  const id = checkout();
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "paid-event",
    result: "success",
  });
  return m.order(id);
}
function deliveredOrder() {
  const o = paidOrder();
  for (const l of o.lines) {
    const owner = m.vendor(l.vendorId).ownerId;
    act(owner, {
      action: "fulfil",
      lineId: l.id,
      variantConfirmed: true,
      evidence: "demo:exact-ordered-variant",
    });
  }
  for (const p of m.order(o.id).packages) {
    act("rider", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "collected",
    });
    act("hub", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "hub_received",
    });
    act("hub", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "consolidated",
    });
    act("rider", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "dispatched",
    });
  }
  act("david", {
    action: "receive",
    orderId: o.id,
    code: o.id.slice(-6).toUpperCase(),
  });
  return m.order(o.id);
}
function request() {
  return act("david", {
    action: "createRequest",
    fixture: "look-1",
    regions: [
      {
        id: "jeans-region",
        category: "Jeans",
        colour: "Dark denim",
        size: "W34 / L32",
        quantity: 1,
        x: 0.2,
        y: 0.4,
        width: 0.6,
        height: 0.5,
      },
    ],
    budget: 5000000,
    city: "Lagos",
    deadline: m.later(120),
    intent: "Budget recreation",
    preference: "similar",
    scope: "Selected pieces",
  }).id!;
}
test("six seed totals and real delivered-cost comparison use integer kobo", () => {
  assert.deepEqual(
    m.bootstrap(null).looks.map((l) => l.total),
    [11800000, 7600000, 9500000, 11000000, 6500000, 9900000],
  );
  const local = m.product("piece-1-3"),
    interstate = m.product("piece-1-3-ibadan");
  assert.equal(local.price, 3000000);
  assert.ok(local.price > interstate.price);
  assert.ok(
    local.price + deliveryQuote([local], "Lagos") <
      interstate.price + deliveryQuote([interstate], "Lagos"),
  );
});
test("creator posts a tagged look; social choices persist privately; only W34 jeans added", () => {
  const post = act("creator-1", {
    action: "postLook",
    title: "My city fit",
    caption: "Original outfit fixture",
    style: "Streetwear",
    mediaId: "demo:look-1",
    items: m.look("look-1").items,
  });
  assert.ok(post.id);
  act("david", { action: "social", kind: "saved", targetId: post.id! });
  act("david", { action: "social", kind: "following", targetId: "creator-1" });
  act("david", { action: "social", kind: "liked", targetId: post.id! });
  const state = m.bootstrap(m.user("david"));
  assert.ok(state.saved.includes(post.id!));
  assert.ok(state.following.includes("creator-1"));
  assert.equal(m.bootstrap(m.user("amaka")).liked.length, 0);
  act("david", {
    action: "addBag",
    items: [
      {
        variantId: variant("piece-1-3", "W34 / L32"),
        quantity: 1,
        lookId: post.id!,
      },
    ],
  });
  assert.equal(m.bag("david").length, 1);
  assert.equal(m.bag("david")[0].price, 3000000);
  assert.equal(
    commandSchema.safeParse({ action: "sendMessage", text: "hello" }).success,
    false,
  );
});
test("missing size fails; reference basket is 118000, without sneakers 80000, delivered 124500", () => {
  assert.throws(
    () =>
      m.execute(m.user("david"), {
        action: "addBag",
        items: [{ variantId: "", quantity: 1 }],
      }),
    /variantId/,
  );
  assert.throws(() => checkout(), /empty/);
  fullBag();
  assert.equal(
    m.bag("david").reduce((n, b) => n + b.price, 0),
    11800000,
  );
  const shoes = m.bag("david").find((b) => b.productId === "piece-1-4")!;
  act("david", { action: "updateBag", id: shoes.id, quantity: 0 });
  assert.equal(
    m.bag("david").reduce((n, b) => n + b.price, 0),
    8000000,
  );
  act("david", {
    action: "addBag",
    items: [
      {
        variantId: variant("piece-1-4", "EU 42"),
        quantity: 1,
        lookId: "look-1",
      },
    ],
  });
  const id = checkout();
  assert.equal(m.order(id).total, 12450000);
  assert.equal(new Set(m.order(id).lines.map((l) => l.vendorId)).size, 2);
  assert.equal(checkout("david", "checkout-key"), id);
});
test("atomic reservation prevents two buyers purchasing the last unit; expiry releases it", () => {
  const v = variant("piece-1-3-ibadan", "W34 / L32");
  for (const buyer of ["david", "amaka"])
    act(buyer, { action: "addBag", items: [{ variantId: v, quantity: 1 }] });
  const id = checkout("david");
  assert.throws(() => checkout("amaka"), /no longer in stock/);
  assert.equal(
    m.product("piece-1-3-ibadan").variants.find((a) => a.id === v)!.reserved,
    1,
  );
  act("admin", { action: "advanceClock", hours: 1 });
  assert.equal(m.order(id).status, "expired");
  assert.ok(checkout("amaka", "after-expiry"));
});
test("stock/price changes require explicit approval; basket changes cannot silently substitute", () => {
  fullBag();
  const v = variant("piece-1-3", "W34 / L32");
  act("vendor-lagos", {
    action: "stock",
    variantId: v,
    stock: 4,
    price: 3100000,
  });
  assert.throws(() => checkout(), /new price/);
  act("david", { action: "approveBag" });
  assert.equal(m.order(checkout()).subtotal, 11900000);
});
test("payment failure, delayed confirmation and duplicate success keep stock and journal consistent", () => {
  fullBag();
  const id = checkout();
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "failed",
    result: "failure",
  });
  assert.equal(m.order(id).packages.length, 0);
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "delay",
    result: "delayed",
  });
  assert.equal(m.order(id).status, "payment_pending");
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "success",
    result: "success",
  });
  const entries = m.store.all("SELECT * FROM ledger").length;
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "success",
    result: "success",
  });
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "another-success",
    result: "success",
  });
  assert.equal(m.store.all("SELECT * FROM ledger").length, entries);
  assert.equal(m.order(id).packages.length, 2);
  assert.equal(m.store.all("SELECT * FROM rewards").length, 4);
  for (const p of m.order(id).lines)
    assert.equal(
      m
        .product(p.snapshot.productId)
        .variants.find((v) => v.id === p.snapshot.variantId)!.sold,
      1,
    );
  assert.equal(
    m.store.get<{ n: number }>("SELECT SUM(amount) n FROM ledger")!.n,
    0,
  );
});
test("pending vendor cannot quote; approval enables a new listing and private structured offer", () => {
  const rid = request();
  assert.equal(m.bootstrap(m.user("vendor-pending")).requests.length, 0);
  assert.throws(
    () =>
      act("vendor-pending", {
        action: "offer",
        requestId: rid,
        productId: "piece-1-3",
        variantId: variant("piece-1-3", "W34 / L32"),
        kind: "Similar",
        price: 3000000,
        quantity: 1,
        leadHours: 24,
        expiresHours: 24,
        evidence: "demo:proof",
        identity: "",
      }),
    /Only approved/,
  );
  act("vendor-pending", { action: "vendorChallenge" });
  act("vendor-pending", {
    action: "onboardVendor",
    name: "New maker studio",
    city: "Lagos",
    kind: "Tailor",
    consent: true,
    challenge: m.vendor("new-maker").challenge,
    evidence: "demo:workshop",
  });
  act("admin", {
    action: "reviewVendor",
    id: "new-maker",
    decision: "approved",
    reason:
      "Synthetic consent, provider outcomes and workshop evidence checked",
  });
  const pid = act("vendor-pending", {
    action: "listProduct",
    name: "Dark jeans",
    category: "Jeans",
    colour: "Dark denim",
    price: 2800000,
    floor: 2500000,
    chart: "Waist 34 in; inseam 32 in; hip 44 in.",
    sizeSystem: "Waist and inseam inches",
    prepHours: 24,
    mediaId: "demo:piece-1-3",
    identity: "maker-jeans",
    variants: [{ size: "W34 / L32", stock: 2 }],
  }).id!;
  const oid = act("vendor-pending", {
    action: "offer",
    requestId: rid,
    productId: pid,
    variantId: m.product(pid).variants[0].id,
    kind: "Similar",
    price: 2800000,
    quantity: 1,
    leadHours: 24,
    expiresHours: 24,
    evidence: "demo:product",
    identity: "maker-jeans",
  }).id!;
  assert.equal(m.bootstrap(m.user("david")).offers.length, 1);
  assert.equal(m.bootstrap(m.user("amaka")).offers.length, 0);
  assert.equal(m.bootstrap(m.user("vendor-lagos")).offers.length, 0);
  const vendorView = m.bootstrap(m.user("vendor-pending")).requests[0];
  assert.equal(vendorView.budget, undefined);
  assert.equal(vendorView.buyerId, undefined);
  assert.throws(
    () => act("david", { action: "counterOffer", id: oid, price: 2400000 }),
    /minimum/,
  );
  act("david", { action: "counterOffer", id: oid, price: 2600000 });
  act("vendor-pending", {
    action: "offerDecision",
    id: oid,
    decision: "accept-counter",
  });
  assert.equal(m.offer(oid).price, 2600000);
  assert.throws(
    () =>
      act("amaka", { action: "offerDecision", id: oid, decision: "accept" }),
    /not found/,
  );
});
test("Exact requires corroborated fixture identity; near matches remain Similar and expiry is enforced", () => {
  const rid = request();
  const input: Extract<Command, { action: "offer" }> = {
    action: "offer",
    requestId: rid,
    productId: "piece-1-3",
    variantId: variant("piece-1-3", "W34 / L32"),
    kind: "Exact",
    price: 3000000,
    quantity: 1,
    leadHours: 24,
    expiresHours: 1,
    evidence: "demo:proof",
    identity: "invented",
  };
  assert.throws(() => act("vendor-lagos", input), /corroborated/);
  const id = act("vendor-lagos", {
    ...input,
    identity: "fixture-piece-1-3",
  }).id!;
  act("admin", { action: "advanceClock", hours: 2 });
  assert.equal(m.offer(id).status, "expired");
  assert.throws(
    () => act("david", { action: "offerDecision", id, decision: "accept" }),
    /no longer available/,
  );
});
test("delivery scans, one-line wrong-size hold, partial refund and settlement execute once", () => {
  const order = deliveredOrder();
  const shoes = order.lines.find(
    (l) => l.snapshot.name === "Low-top sneakers",
  )!;
  const dispute = act("david", {
    action: "dispute",
    lineId: shoes.id,
    kind: "Wrong size label",
    evidence:
      "Ordered EU 42, delivered label EU 40. Photograph evidence recorded.",
  }).id!;
  act("admin", { action: "advanceClock", hours: 49 });
  assert.equal(m.store.all("SELECT * FROM payouts").length, 3);
  assert.equal(m.line(shoes.id).settledAt, undefined);
  act("admin", { action: "advanceClock", hours: 1 });
  assert.equal(m.store.all("SELECT * FROM payouts").length, 3);
  act("support", {
    action: "resolveDispute",
    id: dispute,
    outcome: "Refund",
    reason: "Actual size label differs from immutable EU 42 order snapshot.",
  });
  assert.equal(m.line(shoes.id).status, "refunded");
  assert.equal(
    m.store.get<{ status: string }>(
      "SELECT status FROM rewards WHERE line_id=?",
      shoes.id,
    )!.status,
    "reversed",
  );
  assert.equal(
    m
      .bootstrap(m.user("creator-1"))
      .rewards.filter((r) => r.status === "available")
      .reduce((n, r) => n + r.amount, 0),
    160000,
  );
  assert.equal(
    m.store.get<{ n: number }>("SELECT SUM(amount) n FROM ledger")!.n,
    0,
  );
  const payout = m.bootstrap(m.user("admin")).payouts[0];
  assert.equal(payout.status, "submitted");
  act("admin", { action: "payout", id: payout.id, decision: "confirm" });
  assert.throws(
    () =>
      act("admin", { action: "payout", id: payout.id, decision: "confirm" }),
    /Submit the payout/,
  );
});
test("correctly supplied size follows fit exchange without affecting unrelated lines", () => {
  const o = deliveredOrder();
  const jeans = o.lines.find((l) => l.snapshot.productId === "piece-1-3")!;
  const id = act("david", {
    action: "dispute",
    lineId: jeans.id,
    kind: "Fit exchange",
    evidence:
      "Delivered W34 L32 matches the order and chart. I prefer a looser fit.",
  }).id!;
  act("support", {
    action: "resolveDispute",
    id,
    outcome: "Fit exchange",
    reason:
      "Correct supplied size. Buyer-paid exchange logistics; no fraud finding.",
  });
  act("admin", { action: "advanceClock", hours: 49 });
  assert.equal(
    m.store.get<{ status: string }>(
      "SELECT status FROM disputes WHERE id=?",
      id,
    )!.status,
    "exchange",
  );
  assert.equal(m.store.all("SELECT * FROM payouts").length, 3);
  assert.equal(m.vendor("form-thread").status, "approved");
});
test("object permissions separate two buyers and vendors, support and admin", () => {
  const o = paidOrder();
  assert.equal(m.bootstrap(m.user("amaka")).orders.length, 0);
  assert.throws(
    () =>
      act("amaka", {
        action: "payment",
        orderId: o.id,
        eventId: "steal",
        result: "success",
      }),
    /not found/,
  );
  const first = m.bootstrap(m.user("vendor-lagos"));
  assert.ok(first.orders[0].lines.every((l) => l.vendorId === "form-thread"));
  assert.equal(first.orders[0].address, undefined);
  assert.equal(m.bootstrap(m.user("vendor-ibadan")).orders.length, 0);
  assert.throws(
    () =>
      act("support", {
        action: "reviewVendor",
        id: "new-maker",
        decision: "approved",
        reason: "bypass",
      }),
    /workspace/,
  );
  assert.throws(
    () =>
      act("vendor-ibadan", {
        action: "fulfil",
        lineId: o.lines[0].id,
        variantConfirmed: true,
        evidence: "demo:proof",
      }),
    /not found/,
  );
  assert.equal(m.bootstrap(m.user("support")).ledger.length, 0);
});
test("public contact details are blocked and unreviewed photo posts stay unpublished", () => {
  for (const text of [
    "Call 08012345678",
    "sales@example.com",
    "www.shop.test",
    "WhatsApp me",
    "Pay direct",
    "Scan this QR code",
  ])
    assert.throws(() => contactGuard(text), /commercial contact/);
  assert.throws(
    () =>
      act("creator-1", {
        action: "postLook",
        title: "Call 08012345678",
        caption: "Buy direct",
        style: "Streetwear",
        mediaId: "demo:look-1",
        items: m.look("look-1").items,
      }),
    /commercial contact/,
  );
  m.store.run(
    "INSERT INTO media VALUES(?,?,?,?,?)",
    "private-photo",
    "creator-1",
    "private",
    "/tmp/no-photo",
    m.now(),
  );
  const id = act("creator-1", {
    action: "postLook",
    title: "Original outfit",
    caption: "My style",
    style: "Casual",
    mediaId: "private-photo",
    items: m.look("look-1").items,
  }).id!;
  assert.throws(() => m.look(id), /unavailable/);
  assert.equal(m.bootstrap(m.user("support")).tickets.length, 1);
});
test("financial agreements balance without double commission; ledger refuses mutations", () => {
  assert.deepEqual(allocation(5000000, true), {
    vendor: 4500000,
    creator: 100000,
    platform: 400000,
  });
  assert.deepEqual(allocation(5000000, true, "fixed", 4000000), {
    vendor: 4000000,
    creator: 100000,
    platform: 900000,
  });
  assert.throws(() => allocation(1000.5, false), /integer/);
  paidOrder();
  assert.throws(() => m.store.run("UPDATE ledger SET amount=0"), /append-only/);
  assert.throws(() => m.store.run("DELETE FROM ledger"), /append-only/);
});
test("recovery codes are single-use; sessions expire; client roles and live integrations fail closed", () => {
  const recovery = m.execute(null, {
    action: "recover",
    email: "david@demo.outfynd.test",
  });
  assert.ok(recovery.recoveryToken);
  m.execute(null, {
    action: "resetPassword",
    token: recovery.recoveryToken!,
    password: "a-new-strong-password",
  });
  assert.throws(
    () =>
      m.execute(null, {
        action: "resetPassword",
        token: recovery.recoveryToken!,
        password: "another-strong-password",
      }),
    /invalid or expired/,
  );
  const result = m.execute(null, {
    action: "signIn",
    email: "david@demo.outfynd.test",
    password: "a-new-strong-password",
  });
  assert.equal(m.actor(result.session)?.id, "david");
  m.store.run("UPDATE sessions SET expires_at='2000-01-01T00:00:00Z'");
  assert.equal(m.actor(result.session), null);
  assert.throws(
    () =>
      m.execute(null, {
        action: "profile",
        name: "Admin",
        city: "Lagos",
        role: "admin",
        preferences: "",
        measurements: "",
      }),
    /Sign in/,
  );
  const live = new Marketplace(new Store(":memory:"), false);
  assert.throws(
    () => live.execute(null, { action: "demoLogin", userId: "admin" }),
    /Live integrations/,
  );
  live.store.close();
});

test("fixed retail sourcing snapshots the private supplier agreement and balances an attributed paid line", () => {
  const pid = act("vendor-lagos", {
    action: "listProduct",
    name: "Authorised ivory jacket",
    category: "Jackets",
    colour: "Ivory",
    price: 5000000,
    floor: 4500000,
    pricingModel: "fixed",
    vendorNet: 4000000,
    negotiationEnabled: true,
    chart: "Chest 108 cm. Length 68 cm. Size L.",
    sizeSystem: "Apparel",
    prepHours: 24,
    mediaId: "demo:piece-1-1",
    identity: "authorised-source-fixture",
    variants: [{ size: "L", stock: 2 }],
  }).id!;
  const lookId = act("creator-1", {
    action: "postLook",
    title: "An original sourced look",
    caption: "Synthetic fixture",
    style: "Streetwear",
    mediaId: "demo:look-1",
    items: [{ productId: pid, x: 0.6, y: 0.3 }],
  }).id!;
  act("david", {
    action: "addBag",
    items: [{ variantId: m.product(pid).variants[0].id, quantity: 1, lookId }],
  });
  const id = checkout();
  act("david", {
    action: "payment",
    orderId: id,
    eventId: "fixed-paid",
    result: "success",
  });
  const line = m.order(id).lines[0];
  assert.equal(line.snapshot.pricingModel, "fixed");
  assert.equal(line.vendorPayable, 4000000);
  assert.equal(line.reward, 100000);
  assert.equal(line.platform, 900000);
  const buyer = m.bootstrap(m.user("david"));
  assert.equal(buyer.products.find((p) => p.id === pid)?.vendorNet, undefined);
  assert.equal(buyer.orders[0].lines[0].snapshot.vendorNet, undefined);
  assert.equal(buyer.orders[0].lines[0].vendorPayable, 0);
  assert.equal(
    m.store.get<{ n: number }>("SELECT SUM(amount) n FROM ledger")!.n,
    0,
  );
});
test("new vendor registration has expiring random capture codes and cannot self-approve", () => {
  const result = m.execute(null, {
    action: "signUp",
    name: "Demo maker",
    email: "maker@example.test",
    password: "example-password-strong",
    city: "Lagos",
  });
  const user = m.actor(result.session)!;
  const v = m.execute(user, { action: "becomeVendor" }).id!;
  const current = m.user(user.id);
  assert.equal(current.role, "vendor");
  assert.equal(m.vendor(v).status, "pending");
  m.execute(current, { action: "vendorChallenge" });
  const first = m.vendor(v).challenge;
  assert.equal(first.length, 8);
  act("admin", { action: "advanceClock", hours: 1 });
  const application = {
    action: "onboardVendor" as const,
    name: "Demo maker studio",
    city: "Lagos" as const,
    kind: "Tailor" as const,
    consent: true,
    challenge: first,
    evidence: "demo:workshop",
  };
  assert.throws(() => m.execute(current, application), /fresh capture code/);
  m.execute(current, { action: "vendorChallenge" });
  assert.notEqual(m.vendor(v).challenge, first);
  m.execute(current, { ...application, challenge: m.vendor(v).challenge });
  assert.throws(
    () =>
      m.execute(current, {
        action: "reviewVendor",
        id: v,
        decision: "approved",
        reason: "self-approval",
      }),
    /workspace/,
  );
});
test("private offer evidence is readable by its buyer, not another buyer or competing vendor", () => {
  const requestId = request(),
    evidence = "private-product-evidence";
  m.store.run(
    "INSERT INTO media VALUES(?,?,?,?,?)",
    evidence,
    "vendor-lagos",
    "private",
    "/tmp/synthetic-proof",
    m.now(),
  );
  act("vendor-lagos", {
    action: "offer",
    requestId,
    productId: "piece-1-3",
    variantId: variant("piece-1-3", "W34 / L32"),
    kind: "Similar",
    price: 3000000,
    quantity: 1,
    leadHours: 24,
    expiresHours: 24,
    evidence,
    identity: "fixture-piece-1-3",
  });
  assert.equal(m.canReadMedia(m.user("david"), evidence), false);
  const ticket = m
    .bootstrap(m.user("admin"))
    .tickets.find((t) => t.type === "Offer evidence review")!;
  act("admin", {
    action: "reviewTicket",
    id: ticket.id,
    status: "resolved",
    reason: "Actual garment evidence reviewed; no commercial contact details.",
  });
  assert.equal(m.canReadMedia(m.user("david"), evidence), true);
  assert.equal(m.canReadMedia(m.user("amaka"), evidence), false);
  assert.equal(m.canReadMedia(m.user("vendor-ibadan"), evidence), false);
  assert.equal(m.canReadMedia(null, evidence), false);
});
test("new pricing windows do not rewrite existing orders and delivery tasks restrict another rider", () => {
  const order = deliveredOrder();
  act("admin", {
    action: "policy",
    commissionBps: 1200,
    creatorBps: 200,
    payoutHours: 168,
    returnHours: 168,
    automaticPayout: false,
  });
  act("admin", { action: "advanceClock", hours: 49 });
  assert.equal(m.store.all("SELECT * FROM payouts").length, 4);
  const row = m.store.get<{ password: string }>(
    "SELECT password FROM users WHERE id=?",
    "rider",
  )!;
  m.store.run(
    "INSERT INTO users VALUES(?,?,?,?,?)",
    "rider-2",
    "rider2@example.test",
    row.password,
    "rider",
    JSON.stringify({
      id: "rider-2",
      name: "Other rider",
      role: "rider",
      city: "Lagos",
    }),
  );
  assert.equal(m.bootstrap(m.user("rider-2")).orders.length, 0);
  const p = order.packages[0];
  assert.throws(
    () =>
      act("rider-2", {
        action: "scan",
        packageId: p.id,
        code: p.code,
        kind: "collected",
      }),
    /not found/,
  );
});
test("whole-basket comparison uses delivered cost, confirmed variants, approved stock and deadlines", () => {
  const id = request();
  const r = m.bootstrap(m.user("david")).requests.find((r) => r.id === id)!;
  assert.equal(r.plans?.length, 3);
  const value = r.plans!.find((p) => p.key === "value")!;
  assert.equal(value.items[0].productId, "piece-1-3");
  assert.equal(value.total, 3650000);
  assert.throws(
    () =>
      act("david", {
        action: "addRequestPlan",
        id,
        key: "value",
        confirm: false,
      }),
    /Confirm every exact/,
  );
  act("david", { action: "addRequestPlan", id, key: "value", confirm: true });
  assert.equal(m.bag("david")[0].lookId, undefined);
  assert.equal(m.bag("david")[0].size, "W34 / L32");
});
test("unavailable item needs buyer approval; only its money and reward reverse while other pieces deliver", () => {
  const o = paidOrder(),
    shoe = o.lines.find((l) => l.vendorId === "sole-studio")!;
  act("vendor-shoes", { action: "unavailableLine", lineId: shoe.id });
  assert.equal(m.line(shoe.id).status, "unavailable");
  assert.throws(
    () => act("amaka", { action: "approvePartial", lineId: shoe.id }),
    /not found/,
  );
  act("david", { action: "approvePartial", lineId: shoe.id });
  act("david", { action: "approvePartial", lineId: shoe.id });
  assert.equal(m.line(shoe.id).status, "refunded");
  const remaining = m.order(o.id).lines.filter((l) => l.status !== "refunded");
  for (const l of remaining)
    act("vendor-lagos", {
      action: "fulfil",
      lineId: l.id,
      variantConfirmed: true,
      evidence: "demo:exact-label",
    });
  for (const p of m
    .order(o.id)
    .packages.filter((p) => p.status !== "cancelled")) {
    act("rider", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "collected",
    });
    act("hub", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "hub_received",
    });
    act("hub", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "consolidated",
    });
    act("rider", {
      action: "scan",
      packageId: p.id,
      code: p.code,
      kind: "dispatched",
    });
  }
  act("david", {
    action: "receive",
    orderId: o.id,
    code: o.id.slice(-6).toUpperCase(),
  });
  assert.equal(m.line(shoe.id).status, "refunded");
  assert.ok(
    m
      .order(o.id)
      .lines.filter((l) => l.id !== shoe.id)
      .every((l) => l.status === "delivered"),
  );
  assert.equal(
    m.store.get<{ n: number }>("SELECT SUM(amount) n FROM ledger")!.n,
    0,
  );
  assert.equal(
    m.store.all(
      "SELECT * FROM ledger WHERE transaction_id=?",
      "refund-" + shoe.id,
    ).length,
    4,
  );
});
test("saved restock alerts notify only buyers whose actual saved look or search includes the product", () => {
  act("david", { action: "social", kind: "search", targetId: "jeans" });
  act("amaka", { action: "social", kind: "search", targetId: "yellow bag" });
  const v = variant("piece-1-3", "W34 / L32");
  act("vendor-lagos", { action: "stock", variantId: v, stock: 6 });
  assert.equal(m.bootstrap(m.user("david")).notices.length, 1);
  assert.equal(m.bootstrap(m.user("amaka")).notices.length, 0);
  assert.deepEqual(m.bootstrap(m.user("david")).savedSearches, ["jeans"]);
});
test("similar alternatives remain shoppable, while public variant fields cannot carry contact details", () => {
  act("david", {
    action: "addBag",
    items: [
      { variantId: variant("piece-3-1", "L"), quantity: 1, lookId: "look-1" },
    ],
  });
  assert.equal(m.bag("david")[0].productId, "piece-3-1");
  assert.throws(
    () =>
      act("vendor-lagos", {
        action: "listProduct",
        name: "Everyday tee",
        category: "Tops",
        colour: "Call 08012345678",
        price: 1000000,
        floor: 900000,
        chart: "Chest 102 cm; length 68 cm.",
        sizeSystem: "Apparel",
        prepHours: 24,
        mediaId: "demo:piece-1-2",
        identity: "",
        variants: [{ size: "M", stock: 2 }],
      }),
    /commercial contact/,
  );
});
