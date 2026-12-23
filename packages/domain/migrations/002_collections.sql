CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 60),
  name_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id, name_key)
);
CREATE TABLE IF NOT EXISTS collection_looks (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  look_id TEXT NOT NULL REFERENCES looks(id) ON DELETE CASCADE,
  added_at TEXT NOT NULL,
  PRIMARY KEY(collection_id, look_id)
);
CREATE INDEX IF NOT EXISTS collections_owner ON collections(owner_id);
CREATE INDEX IF NOT EXISTS collection_looks_look ON collection_looks(look_id);
CREATE TRIGGER IF NOT EXISTS unsaved_look_collection_cleanup
AFTER DELETE ON social WHEN OLD.kind = 'saved'
BEGIN
  DELETE FROM collection_looks
  WHERE look_id = OLD.target_id
    AND collection_id IN (SELECT id FROM collections WHERE owner_id = OLD.user_id);
END;
