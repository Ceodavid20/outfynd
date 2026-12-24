CREATE TABLE service_operations (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  environment TEXT NOT NULL CHECK(environment IN ('test','live')),
  idempotency_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('prepared','running','pending','accepted','succeeded','failed','review')),
  reference TEXT,
  data TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(owner_id,kind,environment,idempotency_key)
);
CREATE UNIQUE INDEX service_subject_once ON service_operations(kind,environment,subject_id)
  WHERE kind IN ('payment','payout','verification','shipment');
CREATE INDEX service_owner ON service_operations(owner_id,created_at);
CREATE INDEX service_reference ON service_operations(reference,kind,environment);
CREATE TABLE service_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  operation_id TEXT NOT NULL REFERENCES service_operations(id),
  status TEXT NOT NULL CHECK(status IN ('queued','running','completed','retry','review')),
  attempts INTEGER NOT NULL DEFAULT 0,
  run_at TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE service_payout_destinations (
  owner_id TEXT NOT NULL REFERENCES users(id),
  environment TEXT NOT NULL,
  recipient_code TEXT NOT NULL,
  account_name TEXT NOT NULL,
  bank_code TEXT NOT NULL,
  last4 TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('review','approved')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY(owner_id,environment)
);
