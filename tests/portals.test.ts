import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import {
  executeForPortal,
  portalBootstrap,
  portalCookie,
} from "../packages/domain/src/portals";
import { demoPassword } from "../packages/domain/src/seed";
process.env.OUTFYND_MODE = "demo";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => m.store.close());
test("each website lists only its own demo roles and rejects cross-role sign-in", () => {
  assert.ok(
    portalBootstrap(m, null, "shopper").accounts.every((a) =>
      ["buyer", "creator"].includes(a.role),
    ),
  );
  assert.ok(
    portalBootstrap(m, null, "seller").accounts.every(
      (a) => !["buyer", "creator"].includes(a.role),
    ),
  );
  assert.throws(
    () =>
      executeForPortal(
        m,
        null,
        { action: "demoLogin", userId: "vendor-lagos" },
        "shopper",
      ),
    /website/,
  );
  assert.throws(
    () =>
      executeForPortal(
        m,
        null,
        { action: "demoLogin", userId: "david" },
        "seller",
      ),
    /website/,
  );
  assert.throws(
    () =>
      executeForPortal(
        m,
        null,
        {
          action: "signIn",
          email: "vendor-lagos@demo.outfynd.test",
          password: demoPassword,
        },
        "shopper",
      ),
    /website/,
  );
  assert.throws(
    () =>
      executeForPortal(
        m,
        null,
        {
          action: "signIn",
          email: "david@demo.outfynd.test",
          password: demoPassword,
        },
        "seller",
      ),
    /website/,
  );
  assert.equal(m.store.all("SELECT * FROM sessions").length, 0);
});
test("sessions are bound to their website even if a token is copied under another cookie name", () => {
  const shopper = executeForPortal(
    m,
    null,
    { action: "demoLogin", userId: "david" },
    "shopper",
  ).session!;
  const seller = executeForPortal(
    m,
    null,
    { action: "demoLogin", userId: "vendor-lagos" },
    "seller",
  ).session!;
  assert.equal(m.actor(shopper, "shopper")?.id, "david");
  assert.equal(m.actor(seller, "seller")?.id, "vendor-lagos");
  assert.equal(m.actor(shopper, "seller"), null);
  assert.equal(m.actor(seller, "shopper"), null);
  assert.notEqual(portalCookie("seller"), portalCookie("shopper"));
});
test("shopper commands cannot apply as sellers, change stock or execute staff actions", () => {
  const user = m.user("david");
  for (const input of [
    { action: "becomeVendor" },
    { action: "vendorChallenge" },
    { action: "advanceClock", hours: 1 },
    {
      action: "sellerSignUp",
      name: "Store",
      email: "store@example.test",
      password: "strong-test-password",
      city: "Lagos",
    },
  ])
    assert.throws(
      () => executeForPortal(m, user, input, "shopper"),
      /unavailable/,
    );
  assert.equal(m.user("david").role, "buyer");
  assert.throws(
    () =>
      executeForPortal(
        m,
        m.user("vendor-lagos"),
        { action: "addBag", items: [] },
        "seller",
      ),
    /fields|unavailable/,
  );
});
test("seller registration creates a pending business account without granting shopping or staff access", () => {
  const result = executeForPortal(
    m,
    null,
    {
      action: "sellerSignUp",
      name: "New local maker",
      email: "maker@example.test",
      password: "strong-test-password",
      city: "Ibadan",
    },
    "seller",
  );
  const user = m.actor(result.session, "seller")!;
  assert.equal(user.role, "vendor");
  assert.equal(m.actor(result.session, "shopper"), null);
  const vendor = m.ownVendor(user, false);
  assert.equal(vendor.status, "pending");
  assert.throws(
    () =>
      executeForPortal(m, user, { action: "advanceClock", hours: 1 }, "seller"),
    /workspace/,
  );
  assert.throws(
    () => executeForPortal(m, user, { action: "vendorChallenge" }, "shopper"),
    /unavailable/,
  );
  assert.throws(() => m.ownVendor(user), /approved/);
});
test("recovery stays within each website and cannot reset the other website accounts", () => {
  const denied = executeForPortal(
    m,
    null,
    { action: "recover", email: "admin@demo.outfynd.test" },
    "shopper",
  );
  assert.equal(denied.recoveryToken, undefined);
  const own = executeForPortal(
    m,
    null,
    { action: "recover", email: "admin@demo.outfynd.test" },
    "seller",
  );
  assert.ok(own.recoveryToken);
  assert.throws(
    () =>
      executeForPortal(
        m,
        null,
        {
          action: "resetPassword",
          token: own.recoveryToken!,
          password: "changed-test-password",
        },
        "shopper",
      ),
    /invalid/,
  );
  assert.equal(
    m.store.get<{ used: number }>(
      "SELECT used FROM recovery WHERE id=?",
      own.recoveryToken!,
    )?.used,
    0,
  );
});
