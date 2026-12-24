import { mkdir, readFile, stat, rename, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const folder =
  process.env.OUTFYND_MODEL_DIR || resolve(root, ".data/ai-models");
const manifest = JSON.parse(
  await readFile(resolve(root, "packages/ai/models.json"), "utf8"),
);
for (const model of manifest.models) {
  for (const file of model.files) {
    const destination = resolve(folder, model.folder, file.path);
    if (
      await stat(destination)
        .then((s) => s.size === file.bytes)
        .catch(() => false)
    ) {
      console.log("Ready:", model.key, file.path);
      continue;
    }
    console.log(
      "Downloading:",
      model.id,
      file.path,
      Math.round(file.bytes / 1048576) + " MiB",
    );
    await mkdir(dirname(destination), { recursive: true });
    const response = await fetch(
      "https://huggingface.co/" +
        model.id +
        "/resolve/" +
        model.revision +
        "/" +
        file.path,
      { signal: AbortSignal.timeout(600000), redirect: "follow" },
    );
    if (!response.ok || !response.body)
      throw new Error(
        "Model download failed: " + response.status + " " + file.path,
      );
    await pipeline(
      Readable.fromWeb(response.body),
      createWriteStream(destination + ".partial"),
    );
    if ((await stat(destination + ".partial")).size !== file.bytes)
      throw new Error("Incomplete model download: " + file.path);
    await rename(destination + ".partial", destination);
  }
}
await writeFile(
  resolve(folder, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  "Local AI model files are ready. Photos are processed offline; no inference API is used.",
);
