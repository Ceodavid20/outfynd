CREATE TABLE IF NOT EXISTS ai_reference_regions (
  cache_key TEXT PRIMARY KEY,
  image TEXT NOT NULL,
  regions TEXT NOT NULL,
  created_at TEXT NOT NULL
);
