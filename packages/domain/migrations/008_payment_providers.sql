ALTER TABLE service_operations ADD COLUMN payment_provider TEXT
  CHECK(payment_provider IS NULL OR payment_provider IN ('paystack','opay'));
UPDATE service_operations SET payment_provider='paystack' WHERE kind='payment';
CREATE INDEX service_payment_provider ON service_operations(payment_provider,reference)
  WHERE kind='payment';
