import { z } from "zod";
import type { Region } from "./index";

export type ImageRect = Pick<Region, "x" | "y" | "width" | "height">;
const rectFields = {
  x: z.number().min(0).max(0.999),
  y: z.number().min(0).max(0.999),
  width: z.number().gt(0).max(1),
  height: z.number().gt(0).max(1),
};
const withinImage = (r: ImageRect) =>
  r.x + r.width <= 1.0001 && r.y + r.height <= 1.0001;
export const imageRectSchema = z
  .object(rectFields)
  .refine(withinImage, "Keep the crop inside the photo.");
export const aiCategories = [
  "Jackets",
  "Tops",
  "Jeans",
  "Trousers",
  "Skirts",
  "Shoes",
  "Bags",
] as const;
const reviewedRegionSchema = z
  .object({
    ...rectFields,
    id: z.string().min(1).max(120),
    category: z.enum(aiCategories),
  })
  .refine(withinImage, "Keep the crop inside the photo.");
export const aiInputSchema = z
  .object({
    mediaId: z.string().min(1).max(120).optional(),
    fixture: z
      .enum(["look-1", "look-2", "look-3", "look-4", "look-5", "look-6"])
      .optional(),
    crop: imageRectSchema.optional(),
    regions: z
      .array(reviewedRegionSchema)
      .min(1)
      .max(8)
      .refine(
        (regions) => new Set(regions.map((r) => r.id)).size === regions.length,
        "Use a different identifier for every piece.",
      )
      .optional(),
  })
  .refine(
    (v) => Number(!!v.mediaId) + Number(!!v.fixture) === 1,
    "Choose one uploaded photo or known reference.",
  )
  .refine(
    (v) => !v.regions || !v.crop,
    "Choose reviewed pieces or a whole-photo crop.",
  );
export type AIInput = z.infer<typeof aiInputSchema>;
export type AIGarment = ImageRect & {
  id: string;
  category: Region["category"];
  label: string;
  colour: string;
  alternatives: string[];
  matches: { productId: string; label: "Similar"; reason: string }[];
};
export type AIResult = {
  provider: "local";
  regionSource?: "detected" | "reviewed";
  detector: string;
  embeddingModel: string;
  garments: AIGarment[];
  limitations: string[];
  durationMs: number;
  analysedAt: string;
};
export type AIAnalysis = {
  id: string;
  status: "queued" | "running" | "completed" | "failed";
  createdAt: string;
  updatedAt: string;
  result?: AIResult;
  error?: string;
};
export type PersistedAIResult = AIResult & {
  visualRanks: Record<string, { productId: string; similarity: number }[]>;
};

export function sameRegion(a: ImageRect, b: ImageRect) {
  return (["x", "y", "width", "height"] as const).every(
    (k) => Math.abs(a[k] - b[k]) < 0.002,
  );
}
export function cosineSimilarity(a: readonly number[], b: readonly number[]) {
  if (
    !a.length ||
    a.length !== b.length ||
    !a.every(Number.isFinite) ||
    !b.every(Number.isFinite)
  )
    throw new Error("Invalid image embedding");
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  if (aa === 0 || bb === 0) throw new Error("Empty image embedding");
  return dot / Math.sqrt(aa * bb);
}
