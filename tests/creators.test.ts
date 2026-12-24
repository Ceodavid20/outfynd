import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import type { Command } from "../packages/domain/src/index";

process.env.OUTFYND_MODE = "demo";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => m.store.close());
const act = (userId: string, command: Command) =>
  m.execute(m.user(userId), command);

test("creator profiles expose only public fields, real post counts and follower totals", () => {
  act("creator-1", {
    action: "profile",
    name: "Kola Ade",
    city: "Lagos",
    bio: "Everyday streetwear, made my own.",
    measurements: "Private chest 104 cm",
    preferences: "Private preference",
  });
  const collection = act("creator-1", {
    action: "createCollection",
    name: "My private inspiration",
  }).id!;
  act("creator-1", {
    action: "collectLook",
    collectionId: collection,
    lookId: "look-2",
    include: true,
  });
  act("david", { action: "social", kind: "following", targetId: "creator-1" });
  const state = m.bootstrap(null),
    profile = state.creators.find((c) => c.id === "creator-1")!;
  assert.equal(profile.bio, "Everyday streetwear, made my own.");
  assert.equal(profile.lookCount, 1);
  assert.equal(profile.repostCount, 0);
  assert.equal(profile.followerCount, 1);
  assert.deepEqual(profile.styles, ["Streetwear"]);
  for (const key of [
    "measurements",
    "preferences",
    "email",
    "collections",
    "saved",
    "liked",
    "password",
  ])
    assert.equal(Object.hasOwn(profile, key), false);
  assert.equal(JSON.stringify(state).includes("My private inspiration"), false);
  assert.throws(
    () =>
      act("creator-1", {
        action: "profile",
        name: "Kola Ade",
        city: "Lagos",
        bio: "WhatsApp 08012345678",
        measurements: "",
        preferences: "",
      }),
    /commercial contact/,
  );
});

test("attributed reposts keep original photo, product markers and reward recipient through further reposts", () => {
  const first = act("creator-2", {
    action: "repostLook",
    lookId: "look-1",
    caption: "Love the proportions.",
  }).id!;
  const repeated = act("creator-2", {
    action: "repostLook",
    lookId: "look-1",
    caption: "A duplicate click.",
  }).id!;
  assert.equal(first, repeated);
  const second = act("creator-3", {
    action: "repostLook",
    lookId: first,
    caption: "My next inspiration.",
  }).id!;
  const original = m.look("look-1"),
    repost = m.look(second);
  assert.equal(repost.originalId, original.id);
  assert.equal(repost.creatorId, "creator-1");
  assert.equal(repost.postedById, "creator-3");
  assert.equal(repost.image, original.image);
  assert.deepEqual(repost.items, original.items);
  assert.equal(repost.repostCaption, "My next inspiration.");
  const profiles = m.bootstrap(null).creators;
  assert.equal(profiles.find((c) => c.id === "creator-1")!.lookCount, 1);
  assert.equal(profiles.find((c) => c.id === "creator-2")!.repostCount, 1);
  const variantId = m
    .product("piece-1-3")
    .variants.find((v) => v.size === "W34 / L32")!.id;
  act("david", {
    action: "addBag",
    items: [{ variantId, quantity: 1, lookId: second }],
  });
  const orderId = act("david", {
    action: "checkout",
    key: "repost-order",
    city: "Lagos",
    address: "17 Example Street, Yaba, Lagos",
    deliveryMode: "consolidated",
  }).id!;
  act("david", {
    action: "payment",
    orderId,
    eventId: "repost-success",
    result: "success",
  });
  const line = m.order(orderId).lines[0];
  assert.equal(line.snapshot.creatorId, "creator-1");
  assert.equal(line.reward, 60000);
  assert.equal(m.bootstrap(m.user("creator-2")).rewards.length, 0);
  assert.equal(m.bootstrap(m.user("creator-3")).rewards.length, 0);
  assert.equal(m.bootstrap(m.user("creator-1")).rewards.length, 1);
});

test("repost policy rejects private uploads, self-credit and contact solicitation; hidden source hides its reposts", () => {
  assert.throws(
    () => act("david", { action: "repostLook", lookId: "look-1", caption: "" }),
    /workspace/,
  );
  assert.throws(
    () =>
      act("creator-1", { action: "repostLook", lookId: "look-1", caption: "" }),
    /already your original/,
  );
  assert.throws(
    () =>
      act("creator-2", {
        action: "repostLook",
        lookId: "look-1",
        caption: "Pay direct",
      }),
    /commercial contact/,
  );
  assert.throws(
    () =>
      act("creator-2", {
        action: "postLook",
        title: "A false original",
        caption: "",
        style: "Streetwear",
        mediaId: "demo:look-2",
        originalId: "look-1",
        items: m.look("look-2").items,
      }),
    /attributed repost action/,
  );
  m.store.run(
    "INSERT INTO media VALUES(?,?,?,?,?)",
    "private-photo",
    "creator-2",
    "private",
    "/tmp/photo",
    m.now(),
  );
  assert.throws(
    () =>
      act("creator-2", {
        action: "repostLook",
        lookId: "private-photo",
        caption: "",
      }),
    /unavailable/,
  );
  const id = act("creator-2", {
    action: "repostLook",
    lookId: "look-1",
    caption: "",
  }).id!;
  m.store.run("UPDATE looks SET status='hidden' WHERE id='look-1'");
  assert.throws(() => m.look(id), /unavailable/);
  assert.equal(
    m.bootstrap(null).looks.some((l) => l.id === id),
    false,
  );
});

test("blocking a creator hides originals, profiles and reposts and removes the follow", () => {
  const id = act("creator-2", {
    action: "repostLook",
    lookId: "look-1",
    caption: "",
  }).id!;
  act("david", { action: "social", kind: "following", targetId: "creator-1" });
  act("david", { action: "social", kind: "blocked", targetId: "creator-1" });
  const state = m.bootstrap(m.user("david"));
  assert.equal(state.following.includes("creator-1"), false);
  assert.equal(
    state.creators.some((c) => c.id === "creator-1"),
    false,
  );
  assert.equal(
    state.looks.some((l) => l.creatorId === "creator-1"),
    false,
  );
  assert.equal(
    state.looks.some((l) => l.id === id),
    false,
  );
  assert.deepEqual(state.blockedProfiles, [
    { id: "creator-1", name: "Kola Ade" },
  ]);
  assert.throws(
    () =>
      act("david", {
        action: "social",
        kind: "following",
        targetId: "creator-1",
      }),
    /Unblock/,
  );
  act("creator-3", {
    action: "social",
    kind: "blocked",
    targetId: "creator-1",
  });
  assert.throws(
    () => act("creator-3", { action: "repostLook", lookId: id, caption: "" }),
    /Unblock/,
  );
  act("david", { action: "social", kind: "blocked", targetId: "creator-1" });
  assert.equal(
    m.bootstrap(m.user("david")).creators.some((c) => c.id === "creator-1"),
    true,
  );
});
