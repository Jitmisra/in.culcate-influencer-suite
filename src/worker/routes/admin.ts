import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import type { Env } from "../lib/env";
import { businessConstants } from "../lib/env";
import { newId } from "../lib/crypto";
import { requireAuth, requireRole } from "../lib/auth";
import type { AuthUser } from "@shared/types";

const app = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>();

app.use("*", requireAuth(), requireRole("super_admin"));

// --- Influencers ---

app.get("/influencers", async (c) => {
  const status = c.req.query("status");
  // For status=pending we want only KYC-submitted applicants — fresh signups
  // who haven't filled the onboarding form yet shouldn't clutter the queue.
  const whereParts: string[] = [];
  if (status) whereParts.push(`i.status = ?`);
  if (status === "pending") whereParts.push(`i.kyc_submitted_at IS NOT NULL`);
  const where = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
  const orderBy = status === "pending" ? "i.kyc_submitted_at DESC" : "i.created_at DESC";
  const stmt = c.env.DB.prepare(
    `SELECT i.id, i.status, i.full_name, i.upi_id, i.mobile, i.created_at, i.approved_at,
            i.kyc_submitted_at,
            u.email, u.display_name, u.id AS user_id,
            (SELECT COUNT(*) FROM referrals r WHERE r.influencer_id = i.id) AS total_signups,
            (SELECT COUNT(*) FROM referrals r WHERE r.influencer_id = i.id AND r.status='converted') AS total_conversions,
            (SELECT COALESCE(SUM(amount),0) FROM commissions c WHERE c.influencer_id = i.id) AS total_earnings
       FROM influencers i
       JOIN users u ON u.id = i.user_id
       ${where}
       ORDER BY ${orderBy}`,
  );
  const rows = status
    ? await stmt.bind(status).all()
    : await stmt.all();
  return c.json({ ok: true, data: rows.results });
});

app.post("/influencers/:id/approve", async (c) => {
  const id = c.req.param("id");
  const user = c.get("user");
  await c.env.DB.prepare(
    `UPDATE influencers SET status='approved', approved_at=datetime('now'), approved_by=? WHERE id=?`,
  )
    .bind(user.id, id)
    .run();
  // Issue the influencer their first referral code on approval, if none exists
  const existing = await c.env.DB.prepare(
    "SELECT id FROM referral_codes WHERE influencer_id = ? LIMIT 1",
  )
    .bind(id)
    .first();
  if (!existing) {
    const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    await c.env.DB.prepare(
      `INSERT INTO referral_codes (id, influencer_id, code, label) VALUES (?,?,?,?)`,
    )
      .bind(newId("rc"), id, code, "default")
      .run();
  }
  // Notify
  await c.env.DB.prepare(
    `INSERT INTO notifications (id, user_id, type, payload_json)
     SELECT ?, user_id, 'approval', json_object('approved', 1) FROM influencers WHERE id = ?`,
  )
    .bind(newId("nt"), id)
    .run();
  return c.json({ ok: true, data: { approved: true } });
});

app.post("/influencers/:id/reject", async (c) => {
  const id = c.req.param("id");
  await c.env.DB.prepare(
    `UPDATE influencers SET status='rejected' WHERE id=?`,
  )
    .bind(id)
    .run();
  return c.json({ ok: true, data: { rejected: true } });
});

const banSchema = z.object({
  reason: z.string().min(1).max(400).optional(),
});
app.post("/influencers/:id/ban", zValidator("json", banSchema), async (c) => {
  const id = c.req.param("id");
  const { reason } = c.req.valid("json");
  const user = c.get("user");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE influencers SET status='banned', banned_at=datetime('now') WHERE id=?`,
    ).bind(id),
    c.env.DB.prepare(
      `INSERT INTO chat_moderation_log (id, actor_admin_id, target_user_id, action, reason)
       SELECT ?, ?, user_id, 'ban_user', ? FROM influencers WHERE id = ?`,
    ).bind(newId("mod"), user.id, reason ?? null, id),
  ]);
  return c.json({ ok: true, data: { banned: true } });
});

const muteSchema = z.object({
  hours: z.number().int().min(1).max(720),
  reason: z.string().max(400).optional(),
});
app.post("/influencers/:id/mute", zValidator("json", muteSchema), async (c) => {
  const id = c.req.param("id");
  const { hours, reason } = c.req.valid("json");
  const user = c.get("user");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE influencers SET status='muted', muted_until=datetime('now', '+${hours} hours') WHERE id=?`,
    ).bind(id),
    c.env.DB.prepare(
      `INSERT INTO chat_moderation_log (id, actor_admin_id, target_user_id, action, reason, metadata)
       SELECT ?, ?, user_id, 'mute_user', ?, json_object('hours', ?) FROM influencers WHERE id = ?`,
    ).bind(newId("mod"), user.id, reason ?? null, hours, id),
  ]);
  return c.json({ ok: true, data: { muted: true, hours } });
});

// --- Payouts ---

app.get("/payouts/pending", async (c) => {
  const { minPayoutInr } = businessConstants(c.env);
  const rows = await c.env.DB.prepare(
    `SELECT i.id AS influencer_id, i.upi_id, u.email, u.display_name,
            COALESCE(SUM(c.amount), 0) AS available
       FROM influencers i
       JOIN users u ON u.id = i.user_id
       LEFT JOIN commissions c ON c.influencer_id = i.id AND c.status = 'available'
      WHERE i.status = 'approved'
      GROUP BY i.id
     HAVING available >= ?
      ORDER BY available DESC`,
  )
    .bind(minPayoutInr)
    .all();
  return c.json({ ok: true, data: rows.results });
});

app.post("/payouts/sweep-cycle", async (c) => {
  // Move pending commissions older than clawback window to 'available'
  const { refundClawbackDays } = businessConstants(c.env);
  await c.env.DB.prepare(
    `UPDATE commissions
        SET status='available', cleared_at=datetime('now')
      WHERE status='pending'
        AND created_at <= datetime('now', '-${refundClawbackDays} days')`,
  ).run();
  return c.json({ ok: true, data: { swept: true } });
});

const processPayoutSchema = z.object({
  influencerId: z.string(),
  rail: z.enum(["razorpay_x", "manual", "paypal"]).default("razorpay_x"),
  railReference: z.string().optional(),
});
app.post(
  "/payouts/process",
  zValidator("json", processPayoutSchema),
  async (c) => {
    const { influencerId, rail, railReference } = c.req.valid("json");
    const { tdsPct, tdsThresholdInr } = businessConstants(c.env);

    const pending = await c.env.DB.prepare(
      `SELECT id, amount FROM commissions WHERE influencer_id = ? AND status = 'available'`,
    )
      .bind(influencerId)
      .all<{ id: string; amount: number }>();
    if (pending.results.length === 0) {
      return c.json({ error: true, code: "no_balance" }, 400);
    }
    const gross = pending.results.reduce((s, r) => s + r.amount, 0);

    // TDS: 5% if cumulative FY earnings exceed threshold
    const fyStart = new Date();
    fyStart.setUTCMonth(3, 1); // April 1
    if (new Date().getUTCMonth() < 3) fyStart.setUTCFullYear(fyStart.getUTCFullYear() - 1);
    const fy = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS s FROM commissions
        WHERE influencer_id = ? AND status IN ('available','paid_out')
          AND created_at >= ?`,
    )
      .bind(influencerId, fyStart.toISOString())
      .first<{ s: number }>();

    const fySum = fy?.s ?? 0;
    const tds = fySum >= tdsThresholdInr ? +(gross * (tdsPct / 100)).toFixed(2) : 0;
    const net = +(gross - tds).toFixed(2);

    const payoutId = newId("po");
    const cycleStart = new Date();
    cycleStart.setUTCDate(1);
    cycleStart.setUTCHours(0, 0, 0, 0);
    const cycleEnd = new Date();

    const updateStmts = pending.results.map((r) =>
      c.env.DB.prepare(
        `UPDATE commissions SET status='paid_out', payout_id=? WHERE id=?`,
      ).bind(payoutId, r.id),
    );

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO payouts (id, influencer_id, cycle_start, cycle_end, gross_amount, tds_amount, net_amount, status, rail, rail_reference, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?, datetime('now'))`,
      ).bind(
        payoutId,
        influencerId,
        cycleStart.toISOString(),
        cycleEnd.toISOString(),
        gross,
        tds,
        net,
        rail,
        railReference ?? null,
      ),
      ...updateStmts,
      c.env.DB.prepare(
        `INSERT INTO notifications (id, user_id, type, payload_json)
         SELECT ?, user_id, 'payout', json_object('amount', ?, 'tds', ?, 'net', ?, 'rail', ?)
           FROM influencers WHERE id = ?`,
      ).bind(newId("nt"), gross, tds, net, rail, influencerId),
    ]);

    return c.json({
      ok: true,
      data: { payoutId, gross, tds, net, rail },
    });
  },
);

// --- Ledger ---
app.get("/ledger", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT 'commission' AS kind, c.id, c.created_at, c.amount, c.status, c.influencer_id, c.referral_id, c.payout_id
       FROM commissions c
       ORDER BY c.created_at DESC
       LIMIT 200`,
  ).all();
  return c.json({ ok: true, data: rows.results });
});

// --- Chat moderation ---
app.get("/chat/messages", async (c) => {
  const limit = Math.min(Number(c.req.query("limit") ?? 50), 200);
  const rows = await c.env.DB.prepare(
    `SELECT m.id, m.sender_id, m.body, m.attachment_url, m.is_pinned, m.deleted_at, m.deleted_by, m.created_at,
            COALESCE(u.display_name, u.email) AS sender_name, u.email AS sender_email, u.role AS sender_role
       FROM chat_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       ORDER BY m.created_at DESC
       LIMIT ?`,
  )
    .bind(limit)
    .all();
  return c.json({ ok: true, data: rows.results });
});

app.get("/chat/moderation-log", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT l.id, l.action, l.reason, l.metadata, l.created_at,
            l.actor_admin_id, l.target_user_id, l.target_message_id,
            au.display_name AS actor_name, au.email AS actor_email,
            tu.display_name AS target_user_name, tu.email AS target_user_email
       FROM chat_moderation_log l
       LEFT JOIN users au ON au.id = l.actor_admin_id
       LEFT JOIN users tu ON tu.id = l.target_user_id
      ORDER BY l.created_at DESC
      LIMIT 200`,
  ).all();
  return c.json({ ok: true, data: rows.results });
});

const moderateMsgSchema = z.object({
  messageId: z.string(),
  reason: z.string().max(400).optional(),
});
app.post(
  "/chat/messages/delete",
  zValidator("json", moderateMsgSchema),
  async (c) => {
    const { messageId, reason } = c.req.valid("json");
    const user = c.get("user");
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE chat_messages SET deleted_at = datetime('now'), deleted_by = ? WHERE id = ?`,
      ).bind(user.id, messageId),
      c.env.DB.prepare(
        `INSERT INTO chat_moderation_log (id, actor_admin_id, target_message_id, action, reason)
         VALUES (?, ?, ?, 'delete_message', ?)`,
      ).bind(newId("mod"), user.id, messageId, reason ?? null),
    ]);
    // Also broadcast the delete through the DO so connected clients see it live.
    const roomId = c.env.CHAT_ROOM.idFromName("global");
    const stub = c.env.CHAT_ROOM.get(roomId);
    c.executionCtx.waitUntil(
      stub.fetch("https://chat/broadcast-delete", {
        method: "POST",
        body: JSON.stringify({ messageId }),
      }),
    );
    return c.json({ ok: true, data: { deleted: true } });
  },
);

const announceSchema = z.object({
  body: z.string().min(1).max(2000),
});
app.post(
  "/announcements",
  zValidator("json", announceSchema),
  async (c) => {
    const { body } = c.req.valid("json");
    const user = c.get("user");
    const id = newId("msg");
    await c.env.DB.prepare(
      `INSERT INTO chat_messages (id, sender_id, body, is_pinned) VALUES (?, ?, ?, 1)`,
    )
      .bind(id, user.id, body)
      .run();
    // Broadcast through the chat room
    const roomId = c.env.CHAT_ROOM.idFromName("global");
    const stub = c.env.CHAT_ROOM.get(roomId);
    c.executionCtx.waitUntil(stub.fetch("https://chat/broadcast", {
      method: "POST",
      body: JSON.stringify({ id, body, senderId: user.id, isPinned: true }),
    }));
    return c.json({ ok: true, data: { id } });
  },
);

// --- Asset upload ---
const assetSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  asset_type: z.enum(["logo", "banner", "video", "screenshot", "caption", "guideline"]),
  platform_tags: z.array(z.string()).default([]),
  caption: z.string().max(1000).optional(),
  storage_key: z.string(),
  preview_url: z.string().url().optional(),
  size_bytes: z.number().int().optional(),
});
app.post("/assets", zValidator("json", assetSchema), async (c) => {
  const data = c.req.valid("json");
  const id = newId("ast");
  await c.env.DB.prepare(
    `INSERT INTO assets (id, title, description, asset_type, platform_tags, caption, storage_key, preview_url, size_bytes, uploaded_by)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  )
    .bind(
      id,
      data.title,
      data.description ?? null,
      data.asset_type,
      JSON.stringify(data.platform_tags),
      data.caption ?? null,
      data.storage_key,
      data.preview_url ?? null,
      data.size_bytes ?? null,
      c.get("user").id,
    )
    .run();
  return c.json({ ok: true, data: { id } });
});

// Direct R2 upload (multipart). For larger files, switch to presigned PUTs.
app.post("/assets/upload", async (c) => {
  const form = await c.req.formData();
  const file = form.get("file") as File | null;
  const filename = form.get("filename") as string | null;
  if (!file) return c.json({ error: true, code: "no_file" }, 400);

  const key = `assets/${Date.now()}-${filename ?? "asset"}`;
  await c.env.R2.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
  });
  return c.json({ ok: true, data: { storage_key: key, size_bytes: file.size } });
});

// --- Commission rates ---
// One row per (influencer_id, product_type); NULL influencer_id is the global
// default for that product. The conversion webhook resolves the most specific
// match (override → default → env fallback).
app.get("/commission-rates", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT cr.id, cr.influencer_id, cr.product_type, cr.amount_inr, cr.updated_at,
            i.full_name, u.email
       FROM commission_rates cr
       LEFT JOIN influencers i ON i.id = cr.influencer_id
       LEFT JOIN users u ON u.id = i.user_id
      ORDER BY (cr.influencer_id IS NULL) DESC, cr.product_type, cr.updated_at DESC`,
  ).all();
  return c.json({ ok: true, data: rows.results });
});

const rateUpsertSchema = z.object({
  influencerId: z.string().nullable().optional(),
  productType: z.enum(["story", "subscription"]),
  amountInr: z.number().int().min(0).max(100000),
});

app.post(
  "/commission-rates",
  zValidator("json", rateUpsertSchema),
  async (c) => {
    const { influencerId, productType, amountInr } = c.req.valid("json");
    const normalizedInfluencer = influencerId && influencerId.length > 0 ? influencerId : null;

    // SQLite treats NULLs as distinct in UNIQUE indexes, so an UPSERT on
    // (influencer_id=NULL, product_type) keeps creating new global default
    // rows. Resolve manually: update if a matching row exists, else insert.
    const existing = await c.env.DB.prepare(
      `SELECT id FROM commission_rates
        WHERE product_type = ?
          AND (influencer_id IS ? OR influencer_id = ?)
        LIMIT 1`,
    )
      .bind(productType, normalizedInfluencer, normalizedInfluencer)
      .first<{ id: string }>();

    if (existing) {
      await c.env.DB.prepare(
        `UPDATE commission_rates
            SET amount_inr = ?, updated_at = datetime('now')
          WHERE id = ?`,
      )
        .bind(amountInr, existing.id)
        .run();
      return c.json({ ok: true, data: { id: existing.id, updated: true } });
    }

    const id = newId("cr");
    await c.env.DB.prepare(
      `INSERT INTO commission_rates (id, influencer_id, product_type, amount_inr)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(id, normalizedInfluencer, productType, amountInr)
      .run();
    return c.json({ ok: true, data: { id, inserted: true } });
  },
);

app.delete("/commission-rates/:id", async (c) => {
  const id = c.req.param("id");
  // Don't allow deleting the global defaults; they should be edited instead.
  const row = await c.env.DB.prepare(
    `SELECT influencer_id FROM commission_rates WHERE id = ?`,
  )
    .bind(id)
    .first<{ influencer_id: string | null }>();
  if (!row) return c.json({ error: true, code: "not_found" }, 404);
  if (row.influencer_id === null) {
    return c.json(
      { error: true, code: "cannot_delete_default", message: "Edit the default amount instead of deleting." },
      400,
    );
  }
  await c.env.DB.prepare(`DELETE FROM commission_rates WHERE id = ?`).bind(id).run();
  return c.json({ ok: true, data: { deleted: true } });
});

// --- Admin DM threads (1:1 with each influencer) ---
app.get("/threads", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT t.id, t.influencer_id, t.last_message_at, t.last_sender_role,
            t.unread_admin, t.created_at,
            i.full_name, i.status, u.email
       FROM admin_threads t
       JOIN influencers i ON i.id = t.influencer_id
       JOIN users u ON u.id = i.user_id
      ORDER BY t.last_message_at DESC NULLS LAST, t.created_at DESC`,
  ).all();
  return c.json({ ok: true, data: rows.results });
});

app.get("/threads/:id/messages", async (c) => {
  const id = c.req.param("id");
  const rows = await c.env.DB.prepare(
    `SELECT m.id, m.sender_role, m.sender_id, m.body, m.deleted_at, m.created_at,
            u.display_name AS sender_name
       FROM admin_messages m
       JOIN users u ON u.id = m.sender_id
      WHERE m.thread_id = ?
      ORDER BY m.created_at ASC
      LIMIT 500`,
  )
    .bind(id)
    .all();
  // Clearing admin unread badge implicit on read.
  await c.env.DB.prepare(`UPDATE admin_threads SET unread_admin = 0 WHERE id = ?`).bind(id).run();
  return c.json({ ok: true, data: rows.results });
});

const adminSendSchema = z.object({ body: z.string().min(1).max(4000) });

app.post(
  "/threads/:id/messages",
  zValidator("json", adminSendSchema),
  async (c) => {
    const id = c.req.param("id");
    const { body } = c.req.valid("json");
    const user = c.get("user");
    const thread = await c.env.DB.prepare(
      `SELECT id, influencer_id FROM admin_threads WHERE id = ?`,
    )
      .bind(id)
      .first<{ id: string; influencer_id: string }>();
    if (!thread) return c.json({ error: true, code: "not_found" }, 404);

    const mid = newId("am");
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO admin_messages (id, thread_id, sender_role, sender_id, body)
         VALUES (?, ?, 'admin', ?, ?)`,
      ).bind(mid, id, user.id, body),
      c.env.DB.prepare(
        `UPDATE admin_threads
            SET last_message_at = datetime('now'),
                last_sender_role = 'admin',
                unread_influencer = unread_influencer + 1
          WHERE id = ?`,
      ).bind(id),
      c.env.DB.prepare(
        `INSERT INTO notifications (id, user_id, type, payload_json)
         SELECT ?, user_id, 'admin_dm', json_object('threadId', ?, 'preview', substr(?, 1, 120))
         FROM influencers WHERE id = ?`,
      ).bind(newId("nt"), id, body, thread.influencer_id),
    ]);
    return c.json({ ok: true, data: { id: mid } });
  },
);

app.post("/threads/:id/messages/:mid/delete", async (c) => {
  const mid = c.req.param("mid");
  const user = c.get("user");
  await c.env.DB.prepare(
    `UPDATE admin_messages
        SET deleted_at = datetime('now'), deleted_by = ?
      WHERE id = ?`,
  )
    .bind(user.id, mid)
    .run();
  return c.json({ ok: true, data: { deleted: true } });
});

// --- Fraud queue ---
app.get("/fraud-flags", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, influencer_id, flag_type, evidence, status, created_at
       FROM fraud_flags WHERE status = 'open' ORDER BY created_at DESC`,
  ).all();
  return c.json({ ok: true, data: rows.results });
});

export default app;
