-- Empty on install: promotions never alter historical orders or tariff baselines.
CREATE TABLE IF NOT EXISTS system_promotions (
  target text PRIMARY KEY CHECK (target = '*' OR target ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  discount_percent numeric(5,2) NOT NULL CHECK(discount_percent > 0 AND discount_percent <= 100),
  starts_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ends_at timestamptz NOT NULL CHECK(ends_at > starts_at)
);
