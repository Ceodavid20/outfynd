CREATE TABLE IF NOT EXISTS checkout_quotes (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  data TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id)
);
CREATE INDEX IF NOT EXISTS checkout_quotes_owner ON checkout_quotes(owner_id, expires_at);
