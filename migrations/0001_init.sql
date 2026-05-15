-- =============================================================
-- Inculcate Influencer Suite — initial schema
-- Tables follow PRD §6 (data model). All timestamps stored as
-- ISO-8601 strings (TEXT) in UTC; converted to IST at the edges.
-- =============================================================

-- Users (creators + admins; end-users referred by influencers also live here)
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT,                          -- nullable for OAuth-only accounts
  display_name    TEXT,
  avatar_url      TEXT,
  role            TEXT NOT NULL DEFAULT 'influencer'  -- influencer | super_admin | subscriber
                    CHECK (role IN ('influencer','super_admin','subscriber')),
  email_verified  INTEGER NOT NULL DEFAULT 0,
  referrer_code   TEXT,                          -- code that brought this user in (nullable)
  notifications_email INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_referrer_code ON users(referrer_code);

-- Influencer profile + KYC
CREATE TABLE IF NOT EXISTS influencers (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','approved','muted','banned','rejected')),
  full_name       TEXT,
  pan             TEXT,           -- KYC: encrypted at rest in production
  mobile          TEXT,
  upi_id          TEXT,
  bank_account    TEXT,
  bank_ifsc       TEXT,
  address         TEXT,
  social_handles  TEXT,           -- JSON: { instagram, youtube, x, ... }
  muted_until     TEXT,
  banned_at       TEXT,
  approved_at     TEXT,
  approved_by     TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_influencers_status ON influencers(status);

-- Referral codes (Phase-2 supports many per influencer; v1 will only create one)
CREATE TABLE IF NOT EXISTS referral_codes (
  id              TEXT PRIMARY KEY,
  influencer_id   TEXT NOT NULL REFERENCES influencers(id) ON DELETE CASCADE,
  code            TEXT NOT NULL UNIQUE,    -- 8-char base62 slug
  label           TEXT,
  is_active       INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_referral_codes_influencer ON referral_codes(influencer_id);

-- Raw click stream (high-volume; trimmed periodically in v2)
CREATE TABLE IF NOT EXISTS referral_clicks (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL,
  ip_hash         TEXT,
  ua_hash         TEXT,
  device_fp       TEXT,
  utm_source      TEXT,
  utm_medium      TEXT,
  utm_campaign    TEXT,
  referrer_url    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_clicks_code_time ON referral_clicks(code, created_at);

-- Per-user attribution record (one row per referred user)
CREATE TABLE IF NOT EXISTS referrals (
  id                  TEXT PRIMARY KEY,
  code                TEXT NOT NULL,
  influencer_id       TEXT NOT NULL REFERENCES influencers(id),
  referred_user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signup_at           TEXT NOT NULL DEFAULT (datetime('now')),
  conversion_at       TEXT,
  refund_at           TEXT,
  status              TEXT NOT NULL DEFAULT 'signed_up'
                        CHECK (status IN ('signed_up','converted','refunded','clawed_back')),
  UNIQUE(referred_user_id)
);
CREATE INDEX IF NOT EXISTS idx_referrals_influencer ON referrals(influencer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_code ON referrals(code);

-- Commission ledger — one row per qualifying conversion
CREATE TABLE IF NOT EXISTS commissions (
  id              TEXT PRIMARY KEY,
  referral_id     TEXT NOT NULL UNIQUE REFERENCES referrals(id) ON DELETE CASCADE,
  influencer_id   TEXT NOT NULL REFERENCES influencers(id),
  amount          REAL NOT NULL,                  -- INR, two decimals
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','available','paid_out','reversed')),
  payout_id       TEXT REFERENCES payouts(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  cleared_at      TEXT,
  reversed_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_commissions_influencer_status ON commissions(influencer_id, status);

-- Payout cycles (monthly v1, daily v2)
CREATE TABLE IF NOT EXISTS payouts (
  id              TEXT PRIMARY KEY,
  influencer_id   TEXT NOT NULL REFERENCES influencers(id),
  cycle_start     TEXT NOT NULL,
  cycle_end       TEXT NOT NULL,
  gross_amount    REAL NOT NULL,
  tds_amount      REAL NOT NULL DEFAULT 0,
  net_amount      REAL NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','processing','paid','failed')),
  rail            TEXT NOT NULL DEFAULT 'razorpay_x',
  rail_reference  TEXT,
  statement_url   TEXT,
  paid_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payouts_influencer ON payouts(influencer_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON payouts(status);

-- Community chat — single global room in v1
CREATE TABLE IF NOT EXISTS chat_messages (
  id              TEXT PRIMARY KEY,
  sender_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body            TEXT NOT NULL,
  attachment_url  TEXT,
  is_pinned       INTEGER NOT NULL DEFAULT 0,
  deleted_at      TEXT,
  deleted_by      TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_chat_messages_time ON chat_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_pinned ON chat_messages(is_pinned) WHERE is_pinned = 1;

-- Moderation audit log — immutable
CREATE TABLE IF NOT EXISTS chat_moderation_log (
  id              TEXT PRIMARY KEY,
  actor_admin_id  TEXT NOT NULL REFERENCES users(id),
  target_user_id  TEXT REFERENCES users(id),
  target_message_id TEXT,
  action          TEXT NOT NULL,        -- delete_message | mute_user | ban_user | pin | unpin
  reason          TEXT,
  metadata        TEXT,                  -- JSON
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Brand asset library (uploaded by super-admin, read-only for influencers)
CREATE TABLE IF NOT EXISTS assets (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  description     TEXT,
  asset_type      TEXT NOT NULL,        -- logo | banner | video | screenshot | caption | guideline
  platform_tags   TEXT,                  -- JSON array: ["instagram","youtube","x","whatsapp"]
  caption         TEXT,
  storage_key     TEXT NOT NULL,        -- R2 object key
  preview_url     TEXT,
  size_bytes      INTEGER,
  uploaded_by     TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_assets_type ON assets(asset_type);

-- Notifications (in-app bell)
CREATE TABLE IF NOT EXISTS notifications (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type            TEXT NOT NULL,        -- conversion | payout | approval | mute | ban | mention | announcement
  payload_json    TEXT NOT NULL,
  read_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

-- Fraud flags / clustering review queue
CREATE TABLE IF NOT EXISTS fraud_flags (
  id              TEXT PRIMARY KEY,
  influencer_id   TEXT REFERENCES influencers(id),
  flag_type       TEXT NOT NULL,        -- self_referral | ip_cluster | device_cluster | manual
  evidence        TEXT NOT NULL,        -- JSON
  status          TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open','reviewed_clean','reviewed_fraud','auto_rejected')),
  reviewed_by     TEXT REFERENCES users(id),
  reviewed_at     TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Refresh tokens for JWT rotation
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  expires_at      TEXT NOT NULL,
  revoked_at      TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);

-- Email verification + magic-link tokens
CREATE TABLE IF NOT EXISTS verification_tokens (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  purpose         TEXT NOT NULL,        -- verify_email | reset_password | invite
  expires_at      TEXT NOT NULL,
  used_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
