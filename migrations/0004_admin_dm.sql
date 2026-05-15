-- 1:1 messaging between each influencer and the admin team. One thread per
-- influencer; either side can post. The community chat (chat_messages /
-- ChatRoom DO) stays for cross-influencer discussion.
CREATE TABLE IF NOT EXISTS admin_threads (
  id                  TEXT PRIMARY KEY,
  influencer_id       TEXT NOT NULL UNIQUE REFERENCES influencers(id) ON DELETE CASCADE,
  last_message_at     TEXT,
  last_sender_role    TEXT,                        -- 'admin' | 'influencer'
  unread_admin        INTEGER NOT NULL DEFAULT 0,  -- pending messages for admins
  unread_influencer   INTEGER NOT NULL DEFAULT 0,  -- pending messages for the influencer
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_messages (
  id              TEXT PRIMARY KEY,
  thread_id       TEXT NOT NULL REFERENCES admin_threads(id) ON DELETE CASCADE,
  sender_role     TEXT NOT NULL CHECK (sender_role IN ('admin', 'influencer')),
  sender_id       TEXT NOT NULL REFERENCES users(id),
  body            TEXT NOT NULL,
  deleted_at      TEXT,
  deleted_by      TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_threads_last      ON admin_threads(last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_messages_thread   ON admin_messages(thread_id, created_at);
