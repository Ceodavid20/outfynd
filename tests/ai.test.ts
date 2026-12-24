import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Store, json } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import {
  enqueueAnalysis,
  readAnalysis,
  analysisPhotoPath,
} from "../packages/domain/src/ai-jobs";
import {
  aiInputSchema,
  cosineSimilarity,
  type PersistedAIResult,
} from "../packages/domain/src/ai";
import { usableDetections, referenceRegion } from "../packages/ai/src/geometry";
import {
  commandSchema,
  type Command,
  type Region,
} from "../packages/domain/src/index";
import { planBasket } from "../packages/domain/src/planner";
process.env.OUTFYND_MODE = "demo";
let m: Marketplace;
beforeEach(() => {
  m = new Marketplace(new Store(":memory:"), true);
});
afterEach(() => m.store.close());
const region: Region = {
  id: "ai-jeans",
  category: "Jeans",
  colour: "",
  size: "W34 / L32",
  quantity: 1,
  x: 0.2,
  y: 0.4,
  width: 0.6,
  height: 0.5,
};
function completed() {
  const id = enqueueAnalysis(m, m.user("david"), { mediaId: "private-photo" });
  const result: PersistedAIResult = {
    provider: "local",
    detector: "unit-test-detector",
    embeddingModel: "unit-test-embedding",
    analysedAt: m.now(),
    durationMs: 1,
    limitations: ["Test fixture; no inference."],
    garments: [
      {
        ...region,
        label: "jeans",
        alternatives: ["Blue"],
        matches: [
          {
            productId: "piece-1-3",
            label: "Similar",
            reason: "Test visual fixture.",
          },
        ],
      },
    ],
    visualRanks: {
      "ai-jeans": [
        { productId: "piece-1-3", similarity: 0.8 },
        { productId: "piece-1-3-ibadan", similarity: 0.7 },
      ],
    },
  };
  m.store.run(
    "UPDATE ai_analyses SET status='completed',result=? WHERE id=?",
    json(result),
    id,
  );
  return id;
}
function request(
  aiAnalysisId: string,
  patch: Partial<Extract<Command, { action: "createRequest" }>> = {},
) {
  return m.execute(m.user("david"), {
    action: "createRequest",
    mediaId: "private-photo",
    regions: [{ ...region }],
    aiAnalysisId,
    budget: 5000000,
    city: "Lagos",
    deadline: m.later(240),
    intent: "Budget recreation",
    preference: "similar",
    scope: "Selected pieces",
    ...patch,
  }).id!;
}
function privatePhoto() {
  m.store.run(
    "INSERT INTO media VALUES(?,?,?,?,?)",
    "private-photo",
    "david",
    "request",
    "/private/test-photo.webp",
    m.now(),
  );
}
test("AI inputs accept one owned photo, reject URLs and invalid crops, and deduplicate pending jobs", () => {
  privatePhoto();
  assert.equal(
    aiInputSchema.safeParse({ mediaId: "x", fixture: "look-1" }).success,
    false,
  );
  assert.equal(
    aiInputSchema.safeParse({ url: "https://example.test/private.jpg" })
      .success,
    false,
  );
  assert.equal(
    aiInputSchema.safeParse({
      mediaId: "x",
      crop: { x: 0.9, y: 0, width: 0.2, height: 1 },
    }).success,
    false,
  );
  const id = enqueueAnalysis(m, m.user("david"), { mediaId: "private-photo" });
  assert.equal(
    enqueueAnalysis(m, m.user("david"), { mediaId: "private-photo" }),
    id,
  );
  assert.throws(
    () => enqueueAnalysis(m, m.user("amaka"), { mediaId: "private-photo" }),
    /own account/,
  );
  assert.throws(
    () => enqueueAnalysis(m, m.user("vendor-lagos"), { fixture: "look-1" }),
    /workspace/,
  );
  assert.throws(
    () => analysisPhotoPath(m.store, { mediaId: "private-photo" }, "amaka"),
    /PHOTO_UNAVAILABLE/,
  );
});
test("analysis results remain owner-only and never expose embedding ranks or scores", () => {
  privatePhoto();
  const id = completed(),
    view = readAnalysis(m, m.user("david"), id);
  assert.equal(view.status, "completed");
  assert.ok(view.result?.garments.length);
  assert.equal(JSON.stringify(view).includes("visualRanks"), false);
  assert.equal(JSON.stringify(view).includes("similarity"), false);
  for (const user of ["amaka", "vendor-lagos", "admin"])
    assert.throws(() => readAnalysis(m, m.user(user), id), /not found/);
  m.store.run("UPDATE variants SET stock=0 WHERE product_id='piece-1-3'");
  assert.deepEqual(
    readAnalysis(m, m.user("david"), id).result?.garments[0].matches.map(
      (match) => match.productId,
    ),
    ["piece-1-3-ibadan"],
  );
});
test("AI queue caps prevent unbounded private inference work", () => {
  enqueueAnalysis(m, m.user("david"), { fixture: "look-1" });
  enqueueAnalysis(m, m.user("david"), { fixture: "look-2" });
  assert.throws(
    () => enqueueAnalysis(m, m.user("david"), { fixture: "look-3" }),
    /existing photo analyses/,
  );
  m.store.run("UPDATE ai_analyses SET status='failed'");
  for (const user of ["david", "amaka", "creator-1", "creator-2"])
    for (const fixture of ["look-1", "look-2"])
      enqueueAnalysis(m, m.user(user), { fixture });
  assert.throws(
    () => enqueueAnalysis(m, m.user("creator-3"), { fixture: "look-1" }),
    /queue is busy/,
  );
});
test("requests accept only their own completed analysis for the same source", () => {
  privatePhoto();
  const id = completed();
  assert.throws(
    () => request(id, { mediaId: undefined, fixture: "look-1" }),
    /different reference/,
  );
  assert.throws(
    () =>
      m.execute(m.user("amaka"), {
        action: "createRequest",
        fixture: "look-1",
        regions: [region],
        aiAnalysisId: id,
        budget: 5000000,
        city: "Lagos",
        deadline: m.later(240),
        intent: "Budget recreation",
        preference: "similar",
        scope: "Selected pieces",
      }),
    /own account/,
  );
  const pending = enqueueAnalysis(m, m.user("david"), { fixture: "look-1" });
  assert.throws(() => request(pending), /completed photo analysis/);
  const requestId = request(id),
    view = m
      .bootstrap(m.user("david"))
      .requests.find((r) => r.id === requestId)!;
  assert.equal(view.aiModel, "unit-test-embedding");
  assert.ok(
    view.matches.some((match) => match.reason.startsWith("Local CLIP")),
  );
  assert.ok(view.matches.every((match) => match.label === "Similar"));
});
test("visual ranking preserves confirmed size, colour, stock and crop constraints", () => {
  privatePhoto();
  const id = completed(),
    requestId = request(id),
    original = m
      .bootstrap(m.user("david"))
      .requests.find((r) => r.id === requestId)!;
  assert.equal(original.matches[0].productId, "piece-1-3");
  const edited = m.requestMatches({
    ...original,
    regions: [{ ...region, x: 0.25, width: 0.5 }],
  });
  assert.ok(edited.every((match) => !match.reason.startsWith("Local CLIP")));
  assert.deepEqual(
    m.requestMatches({ ...original, regions: [{ ...region, size: "EU 999" }] }),
    [],
  );
  assert.deepEqual(
    m.requestMatches({
      ...original,
      regions: [{ ...region, colour: "Purple" }],
    }),
    [],
  );
  m.store.run("UPDATE variants SET stock=0 WHERE product_id='piece-1-3'");
  assert.ok(
    m
      .requestMatches(original)
      .every((match) => match.productId !== "piece-1-3"),
  );
  m.store.run("UPDATE vendors SET status='suspended' WHERE id='denim-yard'");
  assert.ok(
    m
      .requestMatches(original)
      .every((match) => !match.productId.endsWith("ibadan")),
  );
});
test("closest basket uses reviewed visual ordering without overriding budget or exact identity requirements", () => {
  privatePhoto();
  const requestId = request(completed()),
    r = m.bootstrap(m.user("david")).requests.find((r) => r.id === requestId)!;
  const vendors = m.bootstrap(m.user("admin")).vendors;
  const plans = planBasket(r, m.inventory(), vendors, m.now()),
    closest = plans.find((p) => p.key === "closest")!;
  assert.equal(closest.label, "Closest visual match");
  assert.equal(closest.items[0].productId, "piece-1-3");
  assert.equal(
    planBasket({ ...r, budget: 1 }, m.inventory(), vendors, m.now()).length,
    0,
  );
  assert.equal(
    planBasket({ ...r, preference: "exact" }, m.inventory(), vendors, m.now())
      .length,
    0,
  );
});
test("reviewed regions require an explicit size and ignore client ranking fields", () => {
  const base = {
    action: "createRequest",
    fixture: "look-1",
    regions: [{ ...region, size: "" }],
    budget: 5000000,
    city: "Lagos",
    deadline: m.later(240),
    intent: "Budget recreation",
    preference: "similar",
    scope: "Selected pieces",
  };
  assert.equal(commandSchema.safeParse(base).success, false);
  assert.equal(
    commandSchema.safeParse({ ...base, regions: [{ ...region, size: "   " }] })
      .success,
    false,
  );
  const parsed = commandSchema.parse({
    ...base,
    regions: [region],
    visualRanks: { "ai-jeans": ["fake"] },
  });
  assert.equal("visualRanks" in parsed, false);
});
test("garment geometry removes duplicate and invalid detections while preserving layers and shoe pairs", () => {
  const box = { xmin: 20, ymin: 10, xmax: 80, ymax: 50 };
  const found = usableDetections(
    [
      { label: "jacket", score: 0.3, box },
      { label: "shirt", score: 0.1, box },
      {
        label: "shirt",
        score: 0.15,
        box: { xmin: 40, ymin: 20, xmax: 60, ymax: 45 },
      },
      {
        label: "shoe",
        score: 0.08,
        box: { xmin: 25, ymin: 90, xmax: 40, ymax: 100 },
      },
      {
        label: "shoe",
        score: 0.06,
        box: { xmin: 60, ymin: 90, xmax: 75, ymax: 100 },
      },
      {
        label: "jeans",
        score: 0.2,
        box: { xmin: NaN, ymin: 0, xmax: 10, ymax: 20 },
      },
    ],
    100,
    100,
  );
  assert.deepEqual(
    found.map((item) => item.category),
    ["Jackets", "Tops", "Shoes"],
  );
  assert.equal(found[2].width, 0.5);
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.throws(() => cosineSimilarity([0], [0]), /Empty/);
  assert.throws(() => cosineSimilarity([NaN], [1]), /Invalid/);
});

test("reviewed crop searches retain only owned source, geometry and category inputs", () => {
  privatePhoto();
  const input = {
    mediaId: "private-photo",
    regions: [
      { ...region, size: "SECRET_SIZE", similarity: 1, productId: "invented" },
    ],
  };
  const id = enqueueAnalysis(m, m.user("david"), input);
  const stored = JSON.parse(
    m.store.get<{ input: string }>(
      "SELECT input FROM ai_analyses WHERE id=?",
      id,
    )!.input,
  );
  assert.equal(stored.regions[0].category, "Jeans");
  assert.equal(stored.regions[0].size, undefined);
  assert.equal(stored.regions[0].productId, undefined);
  assert.throws(
    () => enqueueAnalysis(m, m.user("amaka"), input),
    /own account/,
  );
  for (const regions of [
    [{ ...region, width: 1 }],
    [region, region],
    [],
    [{ ...region, category: "Passwords" }],
  ])
    assert.equal(
      aiInputSchema.safeParse({ mediaId: "private-photo", regions }).success,
      false,
    );
  assert.equal(
    aiInputSchema.safeParse({
      mediaId: "private-photo",
      regions: [region],
      crop: { x: 0, y: 0, width: 1, height: 1 },
    }).success,
    false,
  );
});

test("catalogue reference crops follow the tagged garment and handle lower-garment ambiguity", () => {
  const detections = usableDetections(
    [
      {
        label: "jacket",
        score: 0.4,
        box: { xmin: 10, ymin: 10, xmax: 40, ymax: 40 },
      },
      {
        label: "jacket",
        score: 0.3,
        box: { xmin: 60, ymin: 10, xmax: 90, ymax: 40 },
      },
      {
        label: "trousers",
        score: 0.2,
        box: { xmin: 50, ymin: 40, xmax: 80, ymax: 95 },
      },
    ],
    100,
    100,
  );
  assert.equal(
    referenceRegion(detections, "Jackets", { x: 0.8, y: 0.2 })?.x,
    0.6,
  );
  assert.equal(
    referenceRegion(detections, "Jeans", { x: 0.6, y: 0.6 })?.y,
    0.4,
  );
  assert.equal(
    referenceRegion(detections, "Shoes", { x: 0.5, y: 0.9 }),
    undefined,
  );
  assert.equal(
    referenceRegion(detections, "Jackets", { x: 0.1, y: 1 }),
    undefined,
  );
});
