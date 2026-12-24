ALTER TABLE sessions ADD COLUMN portal TEXT NOT NULL DEFAULT 'domain'
CHECK(portal IN ('domain','shopper','seller'));
