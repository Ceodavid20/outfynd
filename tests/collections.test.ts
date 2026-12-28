import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";
import { Store, rootDir } from "../packages/domain/src/database";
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

test("private collections support named groups and idempotent membership without duplicating saves", () => {
  const first = act("david", {
    action: "createCollection",
    name: "  Weekend   fits  ",
  }).id!;
  const second = act("david", {
    action: "createCollection",
    name: "For work",
  }).id!;
  for (const id of [first, first, second])
    act("david", {
      action: "collectLook",
      collectionId: id,
      lookId: "look-1",
      include: true,
    });
  const state = m.bootstrap(m.user("david"));
  assert.equal(
    state.collections.find((c) => c.id === first)?.name,
    "Weekend fits",
  );
  assert.ok(state.collections.every((c) => c.lookIds.length === 1));
  assert.equal(state.saved.filter((id) => id === "look-1").length, 1);
  act("david", {
    action: "collectLook",
    collectionId: first,
    lookId: "look-1",
    include: false,
  });
  assert.equal(
    m.bootstrap(m.user("david")).collections.find((c) => c.id === first)
      ?.lookIds.length,
    0,
  );
  assert.deepEqual(
    m.bootstrap(m.user("david")).collections.find((c) => c.id === second)
      ?.lookIds,
    ["look-1"],
  );
  assert.ok(m.bootstrap(m.user("david")).saved.includes("look-1"));
  act("david", {
    action: "renameCollection",
    id: first,
    name: "Weekend plans",
  });
  assert.equal(
    m.bootstrap(m.user("david")).collections.find((c) => c.id === first)?.name,
    "Weekend plans",
  );
  act("david", { action: "deleteCollection", id: second });
  assert.ok(m.bootstrap(m.user("david")).saved.includes("look-1"));
  assert.equal(
    m.store.all("SELECT * FROM collection_looks WHERE collection_id=?", second)
      .length,
    0,
  );
});

test("collection object authorisation hides names and membership from all other roles", () => {
  const id = act("david", {
    action: "createCollection",
    name: "A private surprise",
  }).id!;
  act("david", {
    action: "collectLook",
    collectionId: id,
    lookId: "look-2",
    include: true,
  });
  for (const userId of [
    "amaka",
    "creator-1",
    "vendor-lagos",
    "vendor-ibadan",
    "admin",
    "support",
    "rider",
    "hub",
  ]) {
    assert.deepEqual(m.bootstrap(m.user(userId)).collections, []);
    for (const command of [
      { action: "renameCollection", id, name: "Stolen" },
      { action: "deleteCollection", id },
      {
        action: "collectLook",
        collectionId: id,
        lookId: "look-1",
        include: true,
      },
      {
        action: "collectLook",
        collectionId: id,
        lookId: "look-2",
        include: false,
      },
    ] as Command[])
      assert.throws(
        () => act(userId, command),
        /Collection not found|workspace/,
      );
  }
  assert.deepEqual(m.bootstrap(null).collections, []);
  assert.throws(
    () =>
      m.execute(null, { action: "createCollection", name: "Guest collection" }),
    /Sign in/,
  );
});

test("names are validated and unique per owner; hidden looks and unsaves keep collection state coherent", () => {
  const id = act("david", {
    action: "createCollection",
    name: "Weekend fits",
  }).id!;
  assert.throws(
    () => act("david", { action: "createCollection", name: "WEEKEND  FITS" }),
    /already have/,
  );
  assert.throws(
    () => act("david", { action: "createCollection", name: "   " }),
    /name/,
  );
  assert.throws(
    () =>
      act("david", { action: "renameCollection", id, name: "x".repeat(61) }),
    /name/,
  );
  assert.ok(
    act("amaka", { action: "createCollection", name: "Weekend fits" }).id,
  );
  act("david", {
    action: "collectLook",
    collectionId: id,
    lookId: "look-1",
    include: true,
  });
  act("david", { action: "social", kind: "blocked", targetId: "creator-1" });
  assert.deepEqual(m.bootstrap(m.user("david")).collections[0].lookIds, []);
  assert.throws(
    () =>
      act("david", {
        action: "collectLook",
        collectionId: id,
        lookId: "look-1",
        include: true,
      }),
    /Unblock/,
  );
  act("david", { action: "social", kind: "blocked", targetId: "creator-1" });
  act("david", { action: "social", kind: "saved", targetId: "look-1" });
  assert.equal(
    m.store.all("SELECT * FROM collection_looks WHERE collection_id=?", id)
      .length,
    0,
  );
  act("david", { action: "social", kind: "saved", targetId: "look-1" });
  assert.deepEqual(m.bootstrap(m.user("david")).collections[0].lookIds, []);
  m.store.run("UPDATE looks SET status='hidden' WHERE id='look-2'");
  assert.throws(
    () =>
      act("david", {
        action: "collectLook",
        collectionId: id,
        lookId: "look-2",
        include: true,
      }),
    /unavailable/,
  );
});

test("migration upgrades an existing database without losing saved looks and runs only once", () => {
  const folder = mkdtempSync(join(tmpdir(), "outfynd-collections-")),
    path = join(folder, "legacy.sqlite");
  try {
    const old = new DatabaseSync(path);
    old.exec(
      readFileSync(
        resolve(rootDir, "packages/domain/migrations/001_initial.sql"),
        "utf8",
      ),
    );
    old.prepare("INSERT INTO users VALUES(?,?,?,?,?)").run(
      "owner",
      "owner@example.test",
      "synthetic",
      "buyer",
      JSON.stringify({
        id: "owner",
        name: "Owner",
        city: "Lagos",
        role: "buyer",
      }),
    );
    old
      .prepare("INSERT INTO looks VALUES(?,?,?,?)")
      .run("legacy-look", "owner", "published", "{}");
    old
      .prepare("INSERT INTO social VALUES(?,?,?,?)")
      .run("owner", "saved", "legacy-look", "2026-12-23T00:00:00Z");
    old.close();
    const upgraded = new Store(path);
    assert.equal(upgraded.all("SELECT * FROM social").length, 1);
    assert.deepEqual(
      upgraded
        .all<{ version: number }>(
          "SELECT version FROM migrations ORDER BY version",
        )
        .map((row) => row.version),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    );
    upgraded.run(
      "INSERT INTO collections VALUES(?,?,?,?,?,?)",
      "private",
      "owner",
      "Weekend",
      "weekend",
      "2026-12-23T00:00:00Z",
      "2026-12-23T00:00:00Z",
    );
    upgraded.run(
      "INSERT INTO collection_looks VALUES(?,?,?)",
      "private",
      "legacy-look",
      "2026-12-23T00:00:00Z",
    );
    upgraded.close();
    const reopened = new Store(path);
    assert.equal(reopened.all("SELECT * FROM social").length, 1);
    assert.equal(reopened.all("SELECT * FROM collections").length, 1);
    assert.equal(reopened.all("SELECT * FROM collection_looks").length, 1);
    assert.equal(reopened.all("SELECT * FROM migrations").length, 11);
    assert.equal(reopened.all("SELECT * FROM service_operations").length, 0);
    assert.equal(reopened.all("SELECT * FROM service_events").length, 0);
    reopened.close();
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
