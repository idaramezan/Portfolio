CREATE TABLE IF NOT EXISTS product_drops (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT NOT NULL DEFAULT '',
  release_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'cancelled')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_drop_products (
  product_id TEXT PRIMARY KEY,
  drop_id UUID NOT NULL REFERENCES product_drops(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS product_drop_products_drop_idx ON product_drop_products(drop_id);

CREATE TABLE IF NOT EXISTS product_drop_interests (
  drop_id UUID NOT NULL REFERENCES product_drops(id) ON DELETE RESTRICT,
  email TEXT NOT NULL CHECK (email = lower(trim(email))),
  product_id TEXT NOT NULL,
  locale TEXT NOT NULL CHECK (locale IN ('en', 'tr')),
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending', 'sending', 'sent', 'failed', 'ineligible')),
  delivered_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  first_attempt_at TIMESTAMPTZ,
  delivery_key UUID NOT NULL DEFAULT gen_random_uuid(),
  PRIMARY KEY (drop_id, email)
);
