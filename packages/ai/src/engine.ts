import sharp from "sharp";
import { resolve } from "node:path";
import { statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import {
  env,
  pipeline,
  AutoProcessor,
  AutoTokenizer,
  CLIPVisionModelWithProjection,
  CLIPTextModelWithProjection,
  RawImage,
} from "@huggingface/transformers";
import { rootDir, type Store } from "../../domain/src/database";
import { Marketplace } from "../../domain/src/service";
import {
  cosineSimilarity,
  type AIInput,
  type PersistedAIResult,
} from "../../domain/src/ai";
import type { ImageRect, Product, Look } from "../../domain/src/index";
import { clipConfig, detectorConfig, modelDir, modelsReady } from "./config";
import {
  garmentPrompts,
  usableDetections,
  referenceRegion,
  type Detection,
  type DetectedGarment,
} from "./geometry";

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.useBrowserCache = false;
const session_options = { intraOpNumThreads: 2, interOpNumThreads: 1 };
const modelOptions = {
  dtype: "q8" as const,
  device: "cpu" as const,
  local_files_only: true,
  session_options,
};
const clipPath = resolve(modelDir, clipConfig.folder),
  detectorPath = resolve(modelDir, detectorConfig.folder);
const colours = [
  "Black",
  "White",
  "Ivory",
  "Wine",
  "Blue",
  "Dark denim",
  "Olive",
  "Brown",
  "Yellow",
  "Grey",
  "Pink",
  "Red",
  "Green",
  "Purple",
  "Beige",
];
const categoryWords = {
  Jackets: "jacket",
  Tops: "shirt",
  Jeans: "jeans",
  Trousers: "trousers",
  Skirts: "skirt",
  Shoes: "shoes",
  Bags: "handbag",
};
async function loadClip() {
  if (!modelsReady()) throw new Error("LOCAL_MODELS_NOT_READY");
  return {
    processor: await AutoProcessor.from_pretrained(clipPath, {
      local_files_only: true,
    }),
    tokenizer: await AutoTokenizer.from_pretrained(clipPath, {
      local_files_only: true,
    }),
    vision: await CLIPVisionModelWithProjection.from_pretrained(
      clipPath,
      modelOptions,
    ),
    text: await CLIPTextModelWithProjection.from_pretrained(
      clipPath,
      modelOptions,
    ),
  };
}
type ClipRuntime = Awaited<ReturnType<typeof loadClip>>;
let clipPromise: Promise<ClipRuntime> | undefined;
function clip() {
  return (clipPromise ??= loadClip());
}
async function rawImage(path: string, crop?: ImageRect) {
  let input = sharp(path, { limitInputPixels: 25000000 }).rotate();
  const metadata = await input.metadata();
  if (!metadata.width || !metadata.height) throw new Error("INVALID_PHOTO");
  if (crop) {
    const left = Math.min(
        metadata.width - 1,
        Math.floor(crop.x * metadata.width),
      ),
      top = Math.min(metadata.height - 1, Math.floor(crop.y * metadata.height));
    input = input.extract({
      left,
      top,
      width: Math.max(
        1,
        Math.min(
          metadata.width - left,
          Math.round(crop.width * metadata.width),
        ),
      ),
      height: Math.max(
        1,
        Math.min(
          metadata.height - top,
          Math.round(crop.height * metadata.height),
        ),
      ),
    });
  }
  const { data, info } = await input
    .resize({
      width: 1024,
      height: 1024,
      fit: "inside",
      withoutEnlargement: true,
    })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  return new RawImage(new Uint8ClampedArray(data), info.width, info.height, 3);
}
async function imageVector(image: RawImage) {
  const runtime = await clip();
  const inputs = await runtime.processor(image);
  const output = await runtime.vision(inputs);
  return Array.from(output.image_embeds.data, Number);
}
async function colourTags(
  vector: number[],
  category: DetectedGarment["category"],
) {
  const runtime = await clip();
  const descriptions = colours.map(
    (colour) =>
      "a photograph of " +
      (colour === "Wine" ? "burgundy" : colour.toLowerCase()) +
      " " +
      categoryWords[category],
  );
  const encoded = await runtime.tokenizer(descriptions, {
    padding: true,
    truncation: true,
  });
  const output = await runtime.text(encoded);
  const flat = Array.from(output.text_embeds.data, Number),
    length = vector.length;
  const ranked = colours
    .map((colour, index) => ({
      colour,
      score: cosineSimilarity(
        vector,
        flat.slice(index * length, (index + 1) * length),
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return {
    colour: ranked[0].score - ranked[1].score >= 0.005 ? ranked[0].colour : "",
    alternatives: ranked.slice(0, 3).map((item) => item.colour),
    ranks: ranked,
  };
}
async function refineLowerGarment(
  vector: number[],
  category: DetectedGarment["category"],
) {
  if (!["Jeans", "Trousers"].includes(category)) return category;
  const runtime = await clip(),
    inputs = await runtime.tokenizer(
      [
        "a photograph of denim jeans",
        "a photograph of formal suit trousers",
        "a photograph of cotton chino trousers",
      ],
      { padding: true, truncation: true },
    );
  const output = await runtime.text(inputs),
    flat = Array.from(output.text_embeds.data, Number),
    length = vector.length;
  const scores = [0, 1, 2].map((index) =>
    cosineSimilarity(vector, flat.slice(index * length, (index + 1) * length)),
  );
  return scores[0] >= Math.max(scores[1], scores[2])
    ? ("Jeans" as const)
    : ("Trousers" as const);
}
function productPhoto(store: Store, product: Product) {
  if (/^\/images\/[\w.-]+$/.test(product.image))
    return resolve(rootDir, "apps/web/public", product.image.slice(1));
  if (/^\/api\/media\/[\w-]+$/.test(product.image))
    return store.get<{ path: string }>(
      "SELECT path FROM media WHERE id=?",
      product.image.split("/").pop()!,
    )?.path;
}
async function catalogueVector(
  store: Store,
  product: Product,
  crop?: ImageRect,
) {
  const path = productPhoto(store, product);
  if (!path) return null;
  const info = statSync(path),
    key = [
      clipConfig.id,
      clipConfig.revision,
      product.image,
      info.size,
      info.mtimeMs,
      JSON.stringify(crop || null),
    ].join(":");
  const cached = store.get<{ vector: string }>(
    "SELECT vector FROM image_embeddings WHERE cache_key=?",
    key,
  );
  if (cached) return JSON.parse(cached.vector) as number[];
  const vector = await imageVector(await rawImage(path, crop));
  store.run(
    "INSERT OR REPLACE INTO image_embeddings VALUES(?,?,?,?,?)",
    key,
    product.id,
    clipConfig.id + "@" + clipConfig.revision,
    JSON.stringify(vector),
    new Date().toISOString(),
  );
  return vector;
}
// Published product tags provide additional reference photographs. These crops
// are approximate context windows, never evidence of an exact product identity.
function referencePhotos(store: Store, product: Product) {
  const dimensions: Record<Product["category"], [number, number]> = {
    Jackets: [0.75, 0.46],
    Tops: [0.36, 0.34],
    Jeans: [0.5, 0.56],
    Trousers: [0.5, 0.56],
    Skirts: [0.65, 0.52],
    Shoes: [0.6, 0.16],
    Bags: [0.3, 0.3],
  };
  if (!dimensions[product.category]) return [];
  return store
    .all<{ data: string; x: number; y: number }>(
      "SELECT l.data,i.x,i.y FROM look_items i JOIN looks l ON l.id=i.look_id WHERE i.product_id=? AND l.status='published'",
      product.id,
    )
    .slice(0, 8)
    .map((row) => {
      const look = JSON.parse(row.data) as Look,
        [width, height] = dimensions[product.category];
      const x = Math.max(0, Math.min(1 - width, row.x - width / 2)),
        y = Math.max(0, Math.min(1 - height, row.y - height / 2));
      return {
        product: { ...product, image: look.image },
        point: { x: row.x, y: row.y },
        crop: { x, y, width, height },
      };
    });
}
export async function analysePhoto(
  store: Store,
  input: AIInput,
  photoPath: string,
): Promise<PersistedAIResult> {
  if (!modelsReady()) throw new Error("LOCAL_MODELS_NOT_READY");
  const started = Date.now(),
    image = await rawImage(photoPath, input.crop);
  const market = new Marketplace(store),
    inventory = market.inventory();
  const references = new Map(
    inventory.map((product) => [product.id, referencePhotos(store, product)]),
  );
  const referenceBoxes = new Map<string, DetectedGarment[]>();
  const missingReferences = new Map<string, { path: string; key: string }>();
  for (const refs of references.values())
    for (const ref of refs) {
      if (
        referenceBoxes.has(ref.product.image) ||
        missingReferences.has(ref.product.image)
      )
        continue;
      try {
        const path = productPhoto(store, ref.product);
        if (!path) continue;
        const info = statSync(path),
          key = [
            detectorConfig.id,
            detectorConfig.revision,
            "focused-regions-v1",
            JSON.stringify(garmentPrompts),
            ref.product.image,
            info.size,
            info.mtimeMs,
          ].join(":");
        const cached = store.get<{ regions: string }>(
          "SELECT regions FROM ai_reference_regions WHERE cache_key=?",
          key,
        );
        if (cached)
          referenceBoxes.set(ref.product.image, JSON.parse(cached.regions));
        else if (missingReferences.size < 24)
          missingReferences.set(ref.product.image, { path, key });
      } catch {
        /* Unavailable public references do not fail a private search. */
      }
    }
  let found: (Omit<DetectedGarment, "score"> & { id?: string })[] =
    input.regions?.map((region) => ({
      ...region,
      label: categoryWords[region.category],
    })) || [];
  if (!input.regions || missingReferences.size) {
    const detector = await pipeline(
      "zero-shot-object-detection",
      detectorPath,
      modelOptions,
    );
    const detect = async (photo: RawImage) =>
      usableDetections(
        (await detector(photo, Object.keys(garmentPrompts), {
          top_k: 30,
          threshold: 0.04,
        })) as Detection[],
        photo.width,
        photo.height,
      );
    const detectWithDetails = async (
      path: string,
      frame?: ImageRect,
      prepared?: RawImage,
    ) => {
      const base = await detect(prepared || (await rawImage(path, frame)));
      const cropFrame = frame || { x: 0, y: 0, width: 1, height: 1 };
      for (const [category, view] of [
        ["Tops", { x: 0, y: 0.05, width: 1, height: 0.55 }],
        ["Shoes", { x: 0, y: 0.7, width: 1, height: 0.3 }],
      ] as const) {
        if (base.some((region) => region.category === category)) continue;
        const part = {
          x: cropFrame.x + view.x * cropFrame.width,
          y: cropFrame.y + view.y * cropFrame.height,
          width: view.width * cropFrame.width,
          height: view.height * cropFrame.height,
        };
        const details = await detect(await rawImage(path, part));
        base.push(
          ...details
            .filter((region) => region.category === category)
            .map((region) => ({
              ...region,
              x: view.x + region.x * view.width,
              y: view.y + region.y * view.height,
              width: region.width * view.width,
              height: region.height * view.height,
            })),
        );
      }
      return base
        .sort((a, b) => b.score - a.score)
        .slice(0, 8)
        .sort((a, b) => a.y - b.y);
    };
    try {
      if (!input.regions)
        found = await detectWithDetails(photoPath, input.crop, image);
      for (const [imagePath, reference] of missingReferences) {
        try {
          const boxes = await detectWithDetails(reference.path);
          referenceBoxes.set(imagePath, boxes);
          store.run(
            "INSERT OR REPLACE INTO ai_reference_regions VALUES(?,?,?,?)",
            reference.key,
            imagePath,
            JSON.stringify(boxes),
            new Date().toISOString(),
          );
        } catch {
          /* Keep the approximate tag crop if detection is unavailable. */
        }
      }
    } finally {
      await detector.dispose();
    }
  }
  const output: PersistedAIResult = {
    provider: "local",
    regionSource: input.regions ? "reviewed" : "detected",
    detector:
      detectorConfig.id + "@" + detectorConfig.revision.slice(0, 8) + "/q8",
    embeddingModel:
      clipConfig.id + "@" + clipConfig.revision.slice(0, 8) + "/q8",
    garments: [],
    visualRanks: {},
    limitations: [
      "AI suggestions can miss garments, layers or colours. Check and edit every region.",
      "Visual resemblance does not verify product identity, authenticity or fit.",
      "Sizes are never inferred; confirm your size against the vendor chart.",
    ],
    durationMs: 0,
    analysedAt: new Date().toISOString(),
  };
  const productSimilarity = async (vector: number[], product: Product) => {
    const similarities: number[] = [];
    for (const reference of [
      { product, crop: undefined as ImageRect | undefined },
      ...(references.get(product.id) || []).map((ref) => ({
        ...ref,
        crop:
          referenceRegion(
            referenceBoxes.get(ref.product.image) || [],
            product.category,
            ref.point,
          ) || ref.crop,
      })),
    ]) {
      try {
        const candidate = await catalogueVector(
          store,
          reference.product,
          reference.crop,
        );
        if (candidate) similarities.push(cosineSimilarity(vector, candidate));
      } catch {
        /* Missing photos do not become fabricated matches. */
      }
    }
    return similarities.length ? Math.max(...similarities) : null;
  };
  for (const detection of found) {
    const frame = input.crop || { x: 0, y: 0, width: 1, height: 1 };
    const region = {
      x: frame.x + detection.x * frame.width,
      y: frame.y + detection.y * frame.height,
      width: detection.width * frame.width,
      height: detection.height * frame.height,
    };
    const vector = await imageVector(await rawImage(photoPath, region));
    let category = input.regions
      ? detection.category
      : await refineLowerGarment(vector, detection.category);
    const visualScores = new Map<string, number | null>();
    if (!input.regions && ["Jeans", "Trousers"].includes(category)) {
      const families: { category: typeof category; score: number }[] = [];
      for (const lowerCategory of ["Jeans", "Trousers"] as const) {
        const scores: number[] = [];
        for (const product of inventory.filter(
          (p) => p.category === lowerCategory,
        )) {
          const score = await productSimilarity(vector, product);
          visualScores.set(product.id, score);
          if (score !== null) scores.push(score);
        }
        if (scores.length)
          families.push({
            category: lowerCategory,
            score: Math.max(...scores),
          });
      }
      families.sort((a, b) => b.score - a.score);
      if (
        families.length === 2 &&
        families[0].score > 0.7 &&
        families[0].score - families[1].score > 0.03
      )
        category = families[0].category;
    }
    const colour = await colourTags(vector, category);
    const id = detection.id || "ai-piece-" + randomUUID().slice(0, 12);
    const ranked: { productId: string; similarity: number }[] = [];
    for (const product of inventory.filter(
      (p) =>
        p.category === category &&
        p.variants.some((v) => v.stock - v.reserved > 0),
    )) {
      const similarity = visualScores.has(product.id)
        ? visualScores.get(product.id)!
        : await productSimilarity(vector, product);
      const colourScore =
        colour.ranks.find(
          (tag) => tag.colour.toLowerCase() === product.colour.toLowerCase(),
        )?.score || 0;
      if (similarity !== null)
        ranked.push({
          productId: product.id,
          similarity: 0.85 * similarity + 0.15 * colourScore,
        });
    }
    ranked.sort((a, b) => b.similarity - a.similarity);
    output.visualRanks[id] = ranked;
    output.garments.push({
      id,
      ...region,
      category,
      label: detection.label,
      colour: colour.colour,
      alternatives: colour.alternatives,
      matches: ranked.slice(0, 12).map((match) => ({
        productId: match.productId,
        label: "Similar",
        reason:
          "Local CLIP visual and colour suggestion. Product identity and fit are unverified; confirm colour, size and stock.",
      })),
    });
  }
  output.durationMs = Date.now() - started;
  return output;
}
