CREATE TABLE IF NOT EXISTS ai_analyses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN ('queued','running','completed','failed')),
  input TEXT NOT NULL,
  result TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_analyses_owner ON ai_analyses(owner_id,created_at);
CREATE INDEX IF NOT EXISTS ai_analyses_queue ON ai_analyses(status,created_at);
CREATE TABLE IF NOT EXISTS image_embeddings (
  cache_key TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  vector TEXT NOT NULL,
  created_at TEXT NOT NULL
);
