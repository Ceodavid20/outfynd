import { resolve } from "node:path";
import { statSync } from "node:fs";
import manifest from "../models.json";
import { rootDir } from "../../domain/src/database";
export const modelDir =
  process.env.OUTFYND_MODEL_DIR || resolve(rootDir, ".data/ai-models");
export const detectorConfig = manifest.models.find(
  (model) => model.key === "detector",
)!;
export const clipConfig = manifest.models.find(
  (model) => model.key === "clip",
)!;
export function modelsReady() {
  return manifest.models.every((model) =>
    model.files.every((file) => {
      try {
        return (
          statSync(resolve(modelDir, model.folder, file.path)).size ===
          file.bytes
        );
      } catch {
        return false;
      }
    }),
  );
}
