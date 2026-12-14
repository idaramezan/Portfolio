CREATE TABLE IF NOT EXISTS product_drop_registrations (
  drop_id UUID NOT NULL,
  email TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_title TEXT NOT NULL,
  drop_name TEXT NOT NULL,
  image_url TEXT,
  country TEXT,
  format TEXT,
  subscribed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  newsletter_consent_at TIMESTAMPTZ,
  new_subscriber BOOLEAN NOT NULL DEFAULT false,
  admin_delivery_key UUID NOT NULL DEFAULT gen_random_uuid(),
  admin_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (admin_status IN ('pending','sending','sent','failed')),
  admin_claimed_at TIMESTAMPTZ,
  admin_first_attempt_at TIMESTAMPTZ,
  PRIMARY KEY (drop_id,email,product_id),
  FOREIGN KEY (drop_id,email) REFERENCES product_drop_interests(drop_id,email)
);
CREATE INDEX IF NOT EXISTS product_drop_registrations_demand_idx
  ON product_drop_registrations(drop_id,product_id);
