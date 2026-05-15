-- Dev seed: one super-admin, one approved influencer with sample data.
-- Password for both: "password123"
-- (hash below is SHA-256 of "password123" + a fixed salt "inc_v1")

INSERT OR IGNORE INTO users (id, email, password_hash, display_name, role, email_verified)
VALUES
  ('u_admin', 'admin@inculcate.app',
   '6752fa4f7aaed8296fbfb722362f793a85f2dc1e72b2d0fc3c1a592785b03730',
   'Inculcate Admin', 'super_admin', 1),
  ('u_creator_1', 'demo@inculcate.app',
   '6752fa4f7aaed8296fbfb722362f793a85f2dc1e72b2d0fc3c1a592785b03730',
   'Demo Creator', 'influencer', 1);

INSERT OR IGNORE INTO influencers (id, user_id, status, full_name, upi_id, approved_at)
VALUES
  ('inf_demo', 'u_creator_1', 'approved', 'Demo Creator', 'demo@upi', datetime('now'));

INSERT OR IGNORE INTO referral_codes (id, influencer_id, code, label, is_active)
VALUES
  ('rc_demo_1', 'inf_demo', 'NANI2026', 'launch-instagram', 1),
  ('rc_demo_2', 'inf_demo', 'KIDSTORY', 'youtube-shorts', 1);
