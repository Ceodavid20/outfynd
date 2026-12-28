CREATE TABLE IF NOT EXISTS delivery_addresses (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
  version INTEGER NOT NULL CHECK(version > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS delivery_addresses_owner ON delivery_addresses(owner_id,created_at,id);
CREATE UNIQUE INDEX IF NOT EXISTS delivery_addresses_default ON delivery_addresses(owner_id) WHERE is_default=1;
