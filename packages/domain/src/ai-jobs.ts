import { resolve } from "node:path";
import { Store, rootDir, json, parse } from "./database";
import { Marketplace, DomainError } from "./service";
import {
  aiInputSchema,
  type AIInput,
  type AIAnalysis,
  type PersistedAIResult,
} from "./ai";
import type { User } from "./index";

type AnalysisRow = {
  id: string;
  owner_id: string;
  status: AIAnalysis["status"];
  input: string;
  result: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};
export function enqueueAnalysis(
  market: Marketplace,
  user: User,
  input: unknown,
): string {
  market.auth(user, ["buyer", "creator"]);
  const parsed = aiInputSchema.safeParse(input);
  if (!parsed.success)
    throw new DomainError(
      "Choose a private photo and keep any crop inside its bounds.",
    );
  const value = parsed.data;
  if (value.mediaId) market.ownMedia(user, value.mediaId);
  if (value.fixture && !market.demo)
    throw new DomainError("Demo references are unavailable.", 403);
  return market.store.tx(() => {
    const prior = market.store.get<{ id: string }>(
      "SELECT id FROM ai_analyses WHERE owner_id=? AND input=? AND status IN ('queued','running')",
      user.id,
      json(value),
    );
    if (prior) return prior.id;
    const queued = market.store.get<{ n: number }>(
      "SELECT COUNT(*) n FROM ai_analyses WHERE status IN ('queued','running')",
    )!.n;
    if (queued >= 8)
      throw new DomainError(
        "The local AI queue is busy. Try again shortly or continue with manual tags.",
        429,
      );
    const own = market.store.get<{ n: number }>(
      "SELECT COUNT(*) n FROM ai_analyses WHERE owner_id=? AND status IN ('queued','running')",
      user.id,
    )!.n;
    if (own >= 2)
      throw new DomainError(
        "Your existing photo analyses are still running. Wait for those results.",
        429,
      );
    const id = market.id("analysis"),
      now = new Date().toISOString();
    market.store.run(
      "INSERT INTO ai_analyses VALUES(?,?,?,?,?,?,?,?)",
      id,
      user.id,
      "queued",
      json(value),
      null,
      null,
      now,
      now,
    );
    market.audit(
      user.id,
      "ai.analysis.queued",
      id,
      "Local models only; no external photo processing",
    );
    return id;
  });
}
export function readAnalysis(
  market: Marketplace,
  user: User,
  id: string,
): AIAnalysis {
  const row = market.store.get<AnalysisRow>(
    "SELECT * FROM ai_analyses WHERE id=? AND owner_id=?",
    id,
    user.id,
  );
  if (!row) throw new DomainError("Photo analysis not found.", 404);
  const result = row.result ? parse<PersistedAIResult>(row.result) : undefined;
  const products = market.inventory();
  return {
    id: row.id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    error: row.error || undefined,
    result: result
      ? {
          provider: result.provider,
          regionSource: result.regionSource,
          detector: result.detector,
          embeddingModel: result.embeddingModel,
          durationMs: result.durationMs,
          analysedAt: result.analysedAt,
          limitations: result.limitations,
          garments: result.garments.map((garment) => ({
            ...garment,
            matches: (result.visualRanks[garment.id] || garment.matches)
              .map((match) => ({
                productId: match.productId,
                label: "Similar" as const,
                reason:
                  "Visual suggestion from local image embeddings. Confirm the item, colour and size.",
              }))
              .filter((match) =>
                products.some(
                  (product) =>
                    product.id === match.productId &&
                    product.category === garment.category &&
                    product.variants.some((v) => v.stock - v.reserved > 0),
                ),
              )
              .slice(0, 12),
          })),
        }
      : undefined,
  };
}
export function analysisPhotoPath(
  store: Store,
  input: AIInput,
  ownerId: string,
) {
  if (input.fixture)
    return resolve(rootDir, "apps/web/public/images", input.fixture + ".webp");
  const media = store.get<{ path: string }>(
    "SELECT path FROM media WHERE id=? AND owner_id=?",
    input.mediaId!,
    ownerId,
  );
  if (!media) throw new Error("PHOTO_UNAVAILABLE");
  return media.path;
}
