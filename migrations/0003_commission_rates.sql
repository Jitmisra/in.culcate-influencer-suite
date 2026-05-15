-- Per-product commission rates with optional per-influencer override.
--   influencer_id IS NULL  → global default for that product_type
--   influencer_id != NULL  → override only for that influencer + product_type
-- Resolution: pick the row matching (influencer_id, product_type) first; if
-- none, fall back to (NULL, product_type); if still none, fall back to env
-- COMMISSION_AMOUNT_INR.
CREATE TABLE IF NOT EXISTS commission_rates (
  id              TEXT PRIMARY KEY,
  influencer_id   TEXT REFERENCES influencers(id) ON DELETE CASCADE,
  product_type    TEXT NOT NULL CHECK (product_type IN ('story', 'subscription')),
  amount_inr      INTEGER NOT NULL CHECK (amount_inr >= 0),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (influencer_id, product_type)
);

CREATE INDEX IF NOT EXISTS idx_commission_rates_lookup
  ON commission_rates(product_type, influencer_id);

-- Seed sensible defaults; admin can edit from the UI later.
INSERT OR IGNORE INTO commission_rates (id, influencer_id, product_type, amount_inr)
VALUES
  ('cr_default_story',        NULL, 'story',        20),
  ('cr_default_subscription', NULL, 'subscription', 50);
