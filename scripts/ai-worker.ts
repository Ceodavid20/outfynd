import { Store, json, parse } from "../packages/domain/src/database";
import { analysisPhotoPath } from "../packages/domain/src/ai-jobs";
import type { AIInput } from "../packages/domain/src/ai";
import { analysePhoto } from "../packages/ai/src/engine";

async function main() {
  const store = new Store();
  const row = store.tx(() => {
    const stale = new Date(Date.now() - 240000).toISOString();
    store.run(
      "UPDATE ai_analyses SET status='failed',error=?,updated_at=? WHERE status='running' AND updated_at<?",
      "This local analysis timed out. Retry the photo or continue with manual tags.",
      new Date().toISOString(),
      stale,
    );
    if (store.get("SELECT id FROM ai_analyses WHERE status='running'"))
      return null;
    const next = store.get<{ id: string; owner_id: string; input: string }>(
      "SELECT id,owner_id,input FROM ai_analyses WHERE status='queued' ORDER BY created_at,id LIMIT 1",
    );
    if (next)
      store.run(
        "UPDATE ai_analyses SET status='running',updated_at=? WHERE id=?",
        new Date().toISOString(),
        next.id,
      );
    return next;
  });
  if (!row) {
    store.close();
    return;
  }
  try {
    const input = parse<AIInput>(row.input),
      path = analysisPhotoPath(store, input, row.owner_id);
    const result = await analysePhoto(store, input, path);
    store.run(
      "UPDATE ai_analyses SET status='completed',result=?,error=NULL,updated_at=? WHERE id=? AND status='running'",
      json(result),
      new Date().toISOString(),
      row.id,
    );
  } catch {
    store.run(
      "UPDATE ai_analyses SET status='failed',error=?,updated_at=? WHERE id=? AND status='running'",
      "Local AI could not analyse this photo. Retry or use manual cropping and tags.",
      new Date().toISOString(),
      row.id,
    );
  } finally {
    store.close();
  }
}
void main().catch(() => {
  process.exitCode = 1;
});
