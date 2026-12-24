CREATE TABLE IF NOT EXISTS exchange_rates (
  currency TEXT PRIMARY KEY,
  data TEXT NOT NULL
);
-- Legacy rows keep their existing locations and currency; no amounts change.
UPDATE users SET data=json_set(data,'$.country','NG') WHERE json_extract(data,'$.country') IS NULL;
UPDATE vendors SET data=json_set(data,'$.country','NG') WHERE json_extract(data,'$.country') IS NULL;
UPDATE products SET data=json_set(data,'$.country','NG','$.currency','NGN') WHERE json_extract(data,'$.country') IS NULL;
UPDATE looks SET data=json_set(data,'$.country','NG') WHERE json_extract(data,'$.country') IS NULL;
UPDATE requests SET data=json_set(data,'$.country','NG') WHERE json_extract(data,'$.country') IS NULL;
UPDATE orders SET data=json_set(data,'$.country','NG','$.currency','NGN') WHERE json_extract(data,'$.country') IS NULL;
