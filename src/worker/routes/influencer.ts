import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import type { Env } from "../lib/env";
import { businessConstants } from "../lib/env";
import { base62, newId } from "../lib/crypto";
import { requireApprovedInfluencer, requireAuth } from "../lib/auth";
import type {
  AuthUser,
  DashboardResponse,
  EarningEntry,
  FunnelStep,
  PayoutEntry,
  ReferralCode,
  TimeSeriesPoint,
  ActivityEvent,
} from "@shared/types";

const app = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>();

// --- helpers ---

function rangeToDays(range: string): number {
  switch (range) {
    case "7d": return 7;
    case "30d": return 30;
    case "90d": return 90;
    case "all": return 3650;
    default: return 30;
  }
}

function maskUser(id: string | null | undefined): string {
  if (!id) return "user_anon";
  const tail = id.slice(-4);
  return `user_${tail}`;
}

// --- routes ---

app.get(
  "/dashboard",
  requireAuth(),
  requireApprovedInfluencer(),
  async (c) => {
    const user = c.get("user");
    const range = (c.req.query("range") ?? "30d") as
      | "7d" | "30d" | "90d" | "all" | "custom";
    const days = rangeToDays(range);
    const sinceClause = `AND created_at >= datetime('now', '-${days} days')`;

    const codes = await c.env.DB.prepare(
      `SELECT id, code FROM referral_codes WHERE influencer_id = ? AND is_active = 1`,
    )
      .bind(user.influencerId!)
      .all<{ id: string; code: string }>();
    const codeList = codes.results.map((r) => r.code);

    let totalClicks = 0;
    let signups = 0;
    let paidConversions = 0;
    let pendingEarnings = 0;
    let lifetimeEarnings = 0;

    if (codeList.length > 0) {
      const inPlaceholders = codeList.map(() => "?").join(",");

      const clickRow = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM referral_clicks WHERE code IN (${inPlaceholders}) ${sinceClause}`,
      )
        .bind(...codeList)
        .first<{ n: number }>();
      totalClicks = clickRow?.n ?? 0;

      const signupRow = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM referrals WHERE code IN (${inPlaceholders}) AND signup_at >= datetime('now', '-${days} days')`,
      )
        .bind(...codeList)
        .first<{ n: number }>();
      signups = signupRow?.n ?? 0;

      const convRow = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM referrals WHERE code IN (${inPlaceholders}) AND status = 'converted' AND conversion_at >= datetime('now', '-${days} days')`,
      )
        .bind(...codeList)
        .first<{ n: number }>();
      paidConversions = convRow?.n ?? 0;
    }

    const pending = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS s FROM commissions WHERE influencer_id = ? AND status IN ('pending','available')`,
    )
      .bind(user.influencerId!)
      .first<{ s: number }>();
    pendingEarnings = pending?.s ?? 0;

    const lifetime = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS s FROM commissions WHERE influencer_id = ? AND status IN ('available','paid_out')`,
    )
      .bind(user.influencerId!)
      .first<{ s: number }>();
    lifetimeEarnings = lifetime?.s ?? 0;

    // Projected month-end = current MTD pace × days remaining in month
    const now = new Date();
    const dayOfMonth = now.getUTCDate();
    const daysInMonth = new Date(now.getUTCFullYear(), now.getUTCMonth() + 1, 0).getUTCDate();
    const mtd = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(amount), 0) AS s FROM commissions
        WHERE influencer_id = ? AND created_at >= datetime('now', 'start of month')`,
    )
      .bind(user.influencerId!)
      .first<{ s: number }>();
    const projected =
      dayOfMonth > 0 ? ((mtd?.s ?? 0) / dayOfMonth) * daysInMonth : 0;

    // Funnel
    const funnel: FunnelStep[] = [
      { label: "Clicks", value: totalClicks, dropOffPct: 0 },
      {
        label: "Signups",
        value: signups,
        dropOffPct: totalClicks ? Math.max(0, 100 - (signups / totalClicks) * 100) : 0,
      },
      {
        label: "Paid conversions",
        value: paidConversions,
        dropOffPct: signups ? Math.max(0, 100 - (paidConversions / signups) * 100) : 0,
      },
    ];

    // Daily series — flat GROUP BY queries, merged in JS to avoid hitting
    // SQLite's compound-SELECT term limit on D1.
    const series: TimeSeriesPoint[] = [];
    {
      const points = new Map<string, TimeSeriesPoint>();
      const today = new Date();
      for (let i = 29; i >= 0; i--) {
        const d = new Date(today);
        d.setUTCDate(d.getUTCDate() - i);
        const iso = d.toISOString().slice(0, 10);
        points.set(iso, { date: iso, clicks: 0, signups: 0, conversions: 0, earnings: 0 });
      }

      if (codeList.length > 0) {
        const inPlaceholders = codeList.map(() => "?").join(",");
        const [clicksRows, signupRows, convRows, earnRows] = await Promise.all([
          c.env.DB.prepare(
            `SELECT date(created_at) AS d, COUNT(*) AS n FROM referral_clicks
             WHERE code IN (${inPlaceholders}) AND created_at >= datetime('now', '-30 days')
             GROUP BY d`,
          ).bind(...codeList).all<{ d: string; n: number }>(),
          c.env.DB.prepare(
            `SELECT date(signup_at) AS d, COUNT(*) AS n FROM referrals
             WHERE code IN (${inPlaceholders}) AND signup_at >= datetime('now', '-30 days')
             GROUP BY d`,
          ).bind(...codeList).all<{ d: string; n: number }>(),
          c.env.DB.prepare(
            `SELECT date(conversion_at) AS d, COUNT(*) AS n FROM referrals
             WHERE code IN (${inPlaceholders}) AND status='converted' AND conversion_at >= datetime('now', '-30 days')
             GROUP BY d`,
          ).bind(...codeList).all<{ d: string; n: number }>(),
          c.env.DB.prepare(
            `SELECT date(created_at) AS d, COALESCE(SUM(amount), 0) AS s FROM commissions
             WHERE influencer_id = ? AND created_at >= datetime('now', '-30 days')
             GROUP BY d`,
          ).bind(user.influencerId!).all<{ d: string; s: number }>(),
        ]);

        for (const r of clicksRows.results) {
          const p = points.get(r.d); if (p) p.clicks = r.n;
        }
        for (const r of signupRows.results) {
          const p = points.get(r.d); if (p) p.signups = r.n;
        }
        for (const r of convRows.results) {
          const p = points.get(r.d); if (p) p.conversions = r.n;
        }
        for (const r of earnRows.results) {
          const p = points.get(r.d); if (p) p.earnings = r.s;
        }
      }

      series.push(...points.values());
    }

    // Per-link breakdown
    const links: ReferralCode[] = await getLinkBreakdown(c.env, user.influencerId!);

    // Recent activity (last 50)
    let recentActivity: ActivityEvent[] = [];
    if (codeList.length > 0) {
      const inPlaceholders = codeList.map(() => "?").join(",");
      const acts = await c.env.DB.prepare(
        `SELECT 'click' AS type, code, created_at AS ts, NULL AS user_id, 0 AS amount, utm_source
           FROM referral_clicks WHERE code IN (${inPlaceholders})
         UNION ALL
         SELECT 'signup' AS type, code, signup_at AS ts, referred_user_id AS user_id, 0 AS amount, NULL AS utm_source
           FROM referrals WHERE code IN (${inPlaceholders})
         UNION ALL
         SELECT 'conversion' AS type, code, conversion_at AS ts, referred_user_id AS user_id, ? AS amount, NULL AS utm_source
           FROM referrals WHERE code IN (${inPlaceholders}) AND status = 'converted'
         ORDER BY ts DESC LIMIT 50`,
      )
        .bind(...codeList, ...codeList, businessConstants(c.env).commissionInr, ...codeList)
        .all<{
          type: "click" | "signup" | "conversion";
          code: string;
          ts: string;
          user_id: string | null;
          amount: number;
          utm_source: string | null;
        }>();

      recentActivity = acts.results.map((r) => {
        if (r.type === "click") {
          return { type: "click", ts: r.ts, code: r.code, utm_source: r.utm_source };
        }
        if (r.type === "signup") {
          return { type: "signup", ts: r.ts, code: r.code, userMasked: maskUser(r.user_id) };
        }
        return {
          type: "conversion",
          ts: r.ts,
          code: r.code,
          amount: r.amount,
          userMasked: maskUser(r.user_id),
        };
      });
    }

    const response: DashboardResponse = {
      range,
      kpis: {
        totalClicks,
        signups,
        paidConversions,
        pendingEarnings,
        lifetimeEarnings,
        projectedMonthEnd: Number(projected.toFixed(2)),
      },
      funnel,
      series,
      links,
      recentActivity,
    };
    return c.json({ ok: true, data: response });
  },
);

// --- Links ---
async function getLinkBreakdown(env: Env, influencerId: string): Promise<ReferralCode[]> {
  const rows = await env.DB.prepare(
    `SELECT rc.id, rc.code, rc.label, rc.is_active, rc.created_at,
            (SELECT COUNT(*) FROM referral_clicks WHERE code = rc.code) AS clicks,
            (SELECT COUNT(*) FROM referrals WHERE code = rc.code) AS signups,
            (SELECT COUNT(*) FROM referrals WHERE code = rc.code AND status='converted') AS conversions,
            (SELECT COALESCE(SUM(amount),0) FROM commissions c
               JOIN referrals r ON r.id = c.referral_id
               WHERE r.code = rc.code) AS earnings
       FROM referral_codes rc
       WHERE rc.influencer_id = ?
       ORDER BY rc.created_at DESC`,
  )
    .bind(influencerId)
    .all<{
      id: string; code: string; label: string | null; is_active: number; created_at: string;
      clicks: number; signups: number; conversions: number; earnings: number;
    }>();

  return rows.results.map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    is_active: Boolean(r.is_active),
    created_at: r.created_at,
    clicks: r.clicks,
    signups: r.signups,
    conversions: r.conversions,
    earnings: r.earnings,
  }));
}

app.get("/links", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const user = c.get("user");
  const links = await getLinkBreakdown(c.env, user.influencerId!);
  return c.json({ ok: true, data: links });
});

const createLinkSchema = z.object({
  label: z.string().min(1).max(60),
});
app.post(
  "/links",
  requireAuth(),
  requireApprovedInfluencer(),
  zValidator("json", createLinkSchema),
  async (c) => {
    const user = c.get("user");
    const { label } = c.req.valid("json");

    let code = base62(8).toUpperCase();
    // Collision retry — extremely unlikely but cheap
    for (let i = 0; i < 4; i++) {
      const exists = await c.env.DB.prepare(
        "SELECT 1 FROM referral_codes WHERE code = ?",
      )
        .bind(code)
        .first();
      if (!exists) break;
      code = base62(8).toUpperCase();
    }

    const id = newId("rc");
    await c.env.DB.prepare(
      `INSERT INTO referral_codes (id, influencer_id, code, label) VALUES (?,?,?,?)`,
    )
      .bind(id, user.influencerId!, code, label)
      .run();

    return c.json({ ok: true, data: { id, code, label, clicks: 0, signups: 0, conversions: 0, earnings: 0 } });
  },
);

app.delete("/links/:id", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  await c.env.DB.prepare(
    `UPDATE referral_codes SET is_active = 0 WHERE id = ? AND influencer_id = ?`,
  )
    .bind(id, user.influencerId!)
    .run();
  return c.json({ ok: true, data: { archived: true } });
});

// --- Earnings ---
app.get("/earnings", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const user = c.get("user");
  const rows = await c.env.DB.prepare(
    `SELECT c.id, c.created_at AS date, c.amount, c.status, c.payout_id,
            r.referred_user_id AS user_id
       FROM commissions c
       LEFT JOIN referrals r ON r.id = c.referral_id
       WHERE c.influencer_id = ?
       ORDER BY c.created_at DESC
       LIMIT 200`,
  )
    .bind(user.influencerId!)
    .all<{
      id: string; date: string; amount: number; status: string;
      payout_id: string | null; user_id: string | null;
    }>();

  const data: EarningEntry[] = rows.results.map((r) => ({
    id: r.id,
    date: r.date,
    amount: r.amount,
    status: r.status as never,
    referredUserMasked: maskUser(r.user_id),
    payoutId: r.payout_id,
  }));
  return c.json({ ok: true, data });
});

// --- Payouts ---
app.get("/payouts", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const user = c.get("user");
  const rows = await c.env.DB.prepare(
    `SELECT id, cycle_start, cycle_end, gross_amount, tds_amount, net_amount, status, rail, rail_reference, statement_url, paid_at
       FROM payouts WHERE influencer_id = ? ORDER BY cycle_end DESC`,
  )
    .bind(user.influencerId!)
    .all<{
      id: string; cycle_start: string; cycle_end: string;
      gross_amount: number; tds_amount: number; net_amount: number;
      status: string; rail: string; rail_reference: string | null;
      statement_url: string | null; paid_at: string | null;
    }>();

  const data: PayoutEntry[] = rows.results.map((r) => ({
    id: r.id,
    cycleStart: r.cycle_start,
    cycleEnd: r.cycle_end,
    gross: r.gross_amount,
    tds: r.tds_amount,
    net: r.net_amount,
    status: r.status as never,
    rail: r.rail,
    rail_reference: r.rail_reference,
    statement_url: r.statement_url,
    paid_at: r.paid_at,
  }));

  // Next payout window — end of current month
  const now = new Date();
  const cycleEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 18, 29, 0));

  return c.json({
    ok: true,
    data: {
      nextCycleEnd: cycleEnd.toISOString(),
      history: data,
    },
  });
});

// --- Assets ---
app.get("/assets", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, title, description, asset_type, platform_tags, caption, storage_key, preview_url, size_bytes
       FROM assets ORDER BY created_at DESC`,
  ).all<{
    id: string; title: string; description: string | null; asset_type: string;
    platform_tags: string | null; caption: string | null; storage_key: string;
    preview_url: string | null; size_bytes: number | null;
  }>();
  const data = rows.results.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    asset_type: r.asset_type as never,
    platform_tags: r.platform_tags ? (JSON.parse(r.platform_tags) as string[]) : [],
    caption: r.caption,
    preview_url: r.preview_url,
    download_url: `/api/influencer/assets/${r.id}/download`,
    size_bytes: r.size_bytes,
  }));
  return c.json({ ok: true, data });
});

app.get("/assets/:id/download", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare(
    "SELECT storage_key, title FROM assets WHERE id = ?",
  )
    .bind(id)
    .first<{ storage_key: string; title: string }>();
  if (!row) return c.json({ error: true, code: "not_found" }, 404);
  const obj = await c.env.R2.get(row.storage_key);
  if (!obj) return c.json({ error: true, code: "missing_object" }, 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("Content-Disposition", `attachment; filename="${row.title}"`);
  return new Response(obj.body, { headers });
});

// --- Notifications ---
app.get("/notifications", requireAuth(), async (c) => {
  const user = c.get("user");
  const rows = await c.env.DB.prepare(
    `SELECT id, type, payload_json, read_at, created_at
       FROM notifications WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 50`,
  )
    .bind(user.id)
    .all<{ id: string; type: string; payload_json: string; read_at: string | null; created_at: string }>();
  return c.json({
    ok: true,
    data: rows.results.map((r) => ({
      id: r.id,
      type: r.type,
      payload: JSON.parse(r.payload_json),
      read: Boolean(r.read_at),
      createdAt: r.created_at,
    })),
  });
});

app.post("/notifications/read", requireAuth(), async (c) => {
  const user = c.get("user");
  await c.env.DB.prepare(
    `UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL`,
  )
    .bind(user.id)
    .run();
  return c.json({ ok: true, data: { marked: true } });
});

// --- Talk to admin (1:1 DM thread) ---
// Each approved influencer has exactly one thread with the admin team. The
// first read or send call lazily creates it, so the influencer never sees an
// "empty" state distinct from "no messages yet."
async function getOrCreateThread(env: Env, influencerId: string): Promise<string> {
  const existing = await env.DB.prepare(
    `SELECT id FROM admin_threads WHERE influencer_id = ?`,
  )
    .bind(influencerId)
    .first<{ id: string }>();
  if (existing) return existing.id;
  const id = newId("at");
  await env.DB.prepare(
    `INSERT INTO admin_threads (id, influencer_id) VALUES (?, ?)`,
  )
    .bind(id, influencerId)
    .run();
  return id;
}

app.get("/admin-thread", requireAuth(), requireApprovedInfluencer(), async (c) => {
  const user = c.get("user");
  const threadId = await getOrCreateThread(c.env, user.influencerId!);
  const rows = await c.env.DB.prepare(
    `SELECT m.id, m.sender_role, m.body, m.deleted_at, m.created_at,
            u.display_name AS sender_name
       FROM admin_messages m
       JOIN users u ON u.id = m.sender_id
      WHERE m.thread_id = ?
      ORDER BY m.created_at ASC
      LIMIT 500`,
  )
    .bind(threadId)
    .all();
  // Clear influencer-side unread on read.
  await c.env.DB.prepare(`UPDATE admin_threads SET unread_influencer = 0 WHERE id = ?`)
    .bind(threadId)
    .run();
  return c.json({ ok: true, data: { threadId, messages: rows.results } });
});

const influencerSendSchema = z.object({ body: z.string().min(1).max(4000) });

app.post(
  "/admin-thread/messages",
  requireAuth(),
  requireApprovedInfluencer(),
  zValidator("json", influencerSendSchema),
  async (c) => {
    const user = c.get("user");
    const { body } = c.req.valid("json");
    const threadId = await getOrCreateThread(c.env, user.influencerId!);
    const mid = newId("am");
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO admin_messages (id, thread_id, sender_role, sender_id, body)
         VALUES (?, ?, 'influencer', ?, ?)`,
      ).bind(mid, threadId, user.id, body),
      c.env.DB.prepare(
        `UPDATE admin_threads
            SET last_message_at = datetime('now'),
                last_sender_role = 'influencer',
                unread_admin = unread_admin + 1
          WHERE id = ?`,
      ).bind(threadId),
    ]);
    return c.json({ ok: true, data: { id: mid, threadId } });
  },
);

export default app;
