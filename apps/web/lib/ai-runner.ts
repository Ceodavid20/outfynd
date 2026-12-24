import { spawn, type ChildProcess } from "node:child_process";
import { resolve } from "node:path";
import { rootDir, dataDir } from "../../../packages/domain/src/database";
import { market } from "./market";
import { modelsReady } from "../../../packages/ai/src/config";

const globalRunner = globalThis as unknown as { outfyndAIChild?: ChildProcess };
export function runAIQueue() {
  if (
    globalRunner.outfyndAIChild ||
    !modelsReady() ||
    process.env.OUTFYND_MODE !== "demo"
  )
    return;
  const store = market().store;
  store.run(
    "UPDATE ai_analyses SET status='failed',error=?,updated_at=? WHERE status='running' AND updated_at<?",
    "The local analysis timed out. Retry or continue with manual tags.",
    new Date().toISOString(),
    new Date(Date.now() - 240000).toISOString(),
  );
  if (store.get("SELECT id FROM ai_analyses WHERE status='running'")) return;
  const queued = store.get<{ id: string }>(
    "SELECT id FROM ai_analyses WHERE status='queued' ORDER BY created_at,id LIMIT 1",
  );
  if (!queued) return;
  const child = spawn(
    process.execPath,
    [
      "--max-old-space-size=1536",
      "--import",
      "tsx",
      resolve(rootDir, "scripts/ai-worker.ts"),
    ],
    {
      cwd: rootDir,
      stdio: "ignore",
      env: { ...process.env, OUTFYND_DATA_DIR: dataDir },
    },
  );
  globalRunner.outfyndAIChild = child;
  const timeout = setTimeout(() => {
    child.kill("SIGKILL");
  }, 210000);
  timeout.unref();
  let finished = false;
  const finish = (failed: boolean) => {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    if (failed)
      store.run(
        "UPDATE ai_analyses SET status='failed',error=?,updated_at=? WHERE id=? AND status IN ('queued','running')",
        "Local AI could not complete this analysis. Retry or use manual tags.",
        new Date().toISOString(),
        queued.id,
      );
    globalRunner.outfyndAIChild = undefined;
    setTimeout(runAIQueue, 50).unref();
  };
  child.once("exit", (code, signal) => finish(code !== 0 || !!signal));
  child.once("error", () => finish(true));
}
