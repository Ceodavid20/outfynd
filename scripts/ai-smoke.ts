import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { Store, rootDir } from "../packages/domain/src/database";
import { Marketplace } from "../packages/domain/src/service";
import { analysePhoto } from "../packages/ai/src/engine";
async function main() {
  process.env.OUTFYND_MODE = "demo";
  const store = new Store(
    process.argv.includes("--cache") ? undefined : ":memory:",
  );
  new Marketplace(store, true);
  const look = process.argv[2] || "look-1";
  if (!/^look-[1-6]$/.test(look))
    throw new Error("Choose look-1 through look-6.");
  const result = await analysePhoto(
    store,
    { fixture: look as "look-1" },
    resolve(rootDir, "apps/web/public/images", look + ".webp"),
  );
  mkdirSync(resolve(rootDir, ".data/ai-checks"), { recursive: true });
  writeFileSync(
    resolve(rootDir, ".data/ai-checks", look + ".json"),
    JSON.stringify(result, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        provider: result.provider,
        detector: result.detector,
        embeddingModel: result.embeddingModel,
        durationMs: result.durationMs,
        garments: result.garments.map((g) => ({
          category: g.category,
          colour: g.colour,
          region: [g.x, g.y, g.width, g.height].map((n) => Math.round(n * 100)),
          matches: g.matches.map((m) => m.productId),
        })),
      },
      null,
      2,
    ),
  );
  store.close();
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
