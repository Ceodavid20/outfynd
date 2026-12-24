import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { Store, rootDir } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import { analysePhoto } from "../packages/ai/src/engine";
async function main() {
  process.env.OUTFYND_MODE = "demo";
  const store = new Store(":memory:"),
    market = new Marketplace(store, true);
  const examples = [];
  for (let n = 1; n <= 6; n++) {
    const fixture = ("look-" + n) as "look-1",
      look = market.look(fixture),
      expected = look.items.map((item) => market.product(item.productId));
    const result = await analysePhoto(
      store,
      { fixture },
      resolve(rootDir, "apps/web/public/images", fixture + ".webp"),
    );
    const pieces = expected.map((product) => {
      const garment = result.garments.find(
        (g) => g.category === product.category,
      );
      return {
        category: product.category,
        expectedProductId: product.id,
        detected: !!garment,
        firstMatch: garment?.matches[0]?.productId || null,
        referenceRetrieved: garment?.matches[0]?.productId === product.id,
      };
    });
    const row = {
      fixture,
      durationMs: result.durationMs,
      pieces,
      extraCategories: result.garments
        .filter((g) => !expected.some((p) => p.category === g.category))
        .map((g) => g.category),
    };
    examples.push(row);
    console.log(JSON.stringify(row));
    if (n === 1) {
      assert.equal(pieces.length, 4);
      assert.ok(
        pieces.every((piece) => piece.detected && piece.referenceRetrieved),
        "The supplied first look must retrieve its four known catalogue references.",
      );
      const reviewed = await analysePhoto(
        store,
        {
          fixture,
          regions: result.garments.map(
            ({ id, category, x, y, width, height }) => ({
              id,
              category,
              x,
              y,
              width,
              height,
            }),
          ),
        },
        resolve(rootDir, "apps/web/public/images", fixture + ".webp"),
      );
      assert.equal(reviewed.regionSource, "reviewed");
      assert.deepEqual(
        reviewed.garments.map((g) => g.id),
        result.garments.map((g) => g.id),
      );
      assert.equal(reviewed.garments.length, 4);
    }
  }
  const summary = {
    scope:
      "Closed-catalogue reference retrieval smoke check. The same six public reference photos are indexed; this is not an unseen-photo accuracy benchmark.",
    testedAt: new Date().toISOString(),
    expectedPieces: examples.reduce((n, e) => n + e.pieces.length, 0),
    detectedPieces: examples.reduce(
      (n, e) => n + e.pieces.filter((p) => p.detected).length,
      0,
    ),
    firstReferenceMatches: examples.reduce(
      (n, e) => n + e.pieces.filter((p) => p.referenceRetrieved).length,
      0,
    ),
    examples,
  };
  mkdirSync(resolve(rootDir, ".data/ai-checks"), { recursive: true });
  writeFileSync(
    resolve(rootDir, ".data/ai-checks/evaluation.json"),
    JSON.stringify(summary, null, 2),
  );
  console.log(
    JSON.stringify({
      expectedPieces: summary.expectedPieces,
      detectedPieces: summary.detectedPieces,
      firstReferenceMatches: summary.firstReferenceMatches,
      scope: summary.scope,
    }),
  );
  assert.equal(
    summary.detectedPieces,
    summary.expectedPieces,
    "Every expected garment in the six supplied reference photos should be found.",
  );
  assert.equal(
    summary.firstReferenceMatches,
    summary.expectedPieces,
    "The known public references should be retrieved first.",
  );
  store.close();
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
