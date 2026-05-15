import { Hono } from "hono";
import type { Env } from "../lib/env";
import { newId, sha256Hex } from "../lib/crypto";
import { ipFromRequest, rateLimit } from "../lib/rate-limit";
import { businessConstants } from "../lib/env";
import { resolveCommissionInr, normalizeProductType } from "../lib/commissions";

// Public referral endpoints — no auth required.
const app = new Hono<{ Bindings: Env }>();

// GET /r/:code — set the attribution cookie, log a click, redirect.
app.get(
  "/r/:code",
  rateLimit({ keyer: (c) => `r:${ipFromRequest(c)}`, limit: 60, windowSec: 60 }),
  async (c) => {
    const code = c.req.param("code");
    const link = await c.env.DB.prepare(
      "SELECT id, is_active FROM referral_codes WHERE code = ?",
    )
      .bind(code)
      .first<{ id: string; is_active: number }>();

    if (!link || !link.is_active) {
      return c.redirect(c.env.APP_BASE_URL, 302);
    }

    const ip = ipFromRequest(c);
    const ua = c.req.header("user-agent") ?? "";
    const ipHash = await sha256Hex(ip);
    const uaHash = await sha256Hex(ua);
    const url = new URL(c.req.url);
    const fp = await sha256Hex(`${ip}::${ua}`);

    // Insert click — fire-and-forget for latency, but await in dev for clarity.
    c.executionCtx.waitUntil(
      c.env.DB.prepare(
        `INSERT INTO referral_clicks
           (id, code, ip_hash, ua_hash, device_fp, utm_source, utm_medium, utm_campaign, referrer_url)
         VALUES (?,?,?,?,?,?,?,?,?)`,
      )
        .bind(
          newId("clk"),
          code,
          ipHash,
          uaHash,
          fp,
          url.searchParams.get("utm_source"),
          url.searchParams.get("utm_medium"),
          url.searchParams.get("utm_campaign"),
          c.req.header("referer") ?? null,
        )
        .run(),
    );

    const { attributionWindowDays } = businessConstants(c.env);
    const maxAge = attributionWindowDays * 24 * 60 * 60;
    const cookieDomain =
      c.env.APP_ENV === "prod" ? `Domain=${c.env.SESSION_COOKIE_DOMAIN}; ` : "";

    // Default: send the visitor straight into WhatsApp with a pre-filled
    // "hi ref:CODE" message so the launch bot can attribute them on signup.
    // `?next=…` overrides this for legacy/web flows.
    const nextOverride = url.searchParams.get("next");
    let location: string;
    if (nextOverride) {
      location = nextOverride;
    } else if (c.env.WA_BIZ_NUMBER) {
      const text = encodeURIComponent(`hi ref:${code}`);
      location = `https://wa.me/${c.env.WA_BIZ_NUMBER}?text=${text}`;
    } else {
      // Fallback for local dev without WA_BIZ_NUMBER set.
      location = `${c.env.APP_BASE_URL}/signup?ref=${code}`;
    }

    const headers = new Headers({
      Location: location,
      "Set-Cookie": `inc_ref=${code}; Path=/; ${cookieDomain}Max-Age=${maxAge}; SameSite=Lax${
        c.env.APP_ENV === "prod" ? "; Secure" : ""
      }`,
      "Cache-Control": "no-store",
    });
    return new Response(null, { status: 302, headers });
  },
);

// Internal webhook from payment provider (Razorpay etc) to credit conversions.
// Protected by a shared secret header in production.
//
// Accepts either { userId } (web signup attribution via inc_ref cookie) or
// { phone, code } (WhatsApp launch flow attribution where the user replied
// with `ref:CODE` and never had a web userId). For phone-based attribution we
// upsert the referral row using phone as the unique referred user identifier.
app.post("/api/internal/track-conversion", async (c) => {
  if (c.env.APP_ENV === "prod") {
    const got = c.req.header("x-internal-secret");
    if (!got || got !== c.env.JWT_SECRET) {
      return c.json({ error: true, code: "forbidden" }, 403);
    }
  }
  const body = (await c.req.json()) as {
    userId?: string;
    phone?: string;
    code?: string;
    amountInr?: number;
    productType?: string;
  };
  if (!body?.amountInr || (!body?.userId && !body?.phone)) {
    return c.json({ error: true, code: "bad_request" }, 400);
  }
  const productType = normalizeProductType(body.productType);

  // Path A — userId already attributed at signup time (web flow).
  let referral: { id: string; code: string; influencer_id: string; status: string } | null = null;
  if (body.userId) {
    referral = await c.env.DB.prepare(
      `SELECT id, code, influencer_id, status FROM referrals WHERE referred_user_id = ?`,
    )
      .bind(body.userId)
      .first();
  }

  // Path B — phone + code from launch site. Upsert referral if it doesn't
  // exist yet (the WhatsApp signup may not have hit the suite before paying).
  if (!referral && body.phone && body.code) {
    // The `referrals.referred_user_id` column FKs to `users.id`. WhatsApp-only
    // users don't sign up via the web, so we upsert a synthetic user row keyed
    // by phone so the FK holds and the influencer stats still join cleanly.
    const waUserId = `wa_${body.phone}`;
    referral = await c.env.DB.prepare(
      `SELECT id, code, influencer_id, status FROM referrals WHERE referred_user_id = ?`,
    )
      .bind(waUserId)
      .first();

    if (!referral) {
      const link = await c.env.DB.prepare(
        `SELECT rc.id AS code_id, rc.influencer_id, i.status AS influencer_status
           FROM referral_codes rc
           JOIN influencers i ON i.id = rc.influencer_id
          WHERE rc.code = ? AND rc.is_active = 1`,
      )
        .bind(body.code)
        .first<{ code_id: string; influencer_id: string; influencer_status: string }>();
      if (!link || link.influencer_status !== "approved") {
        return c.json({ ok: true, data: { attributed: false, reason: "code_invalid" } });
      }
      await c.env.DB.prepare(
        `INSERT OR IGNORE INTO users (id, email, password_hash, display_name, role, email_verified, referrer_code)
         VALUES (?, ?, '', ?, 'subscriber', 1, ?)`,
      )
        .bind(waUserId, `${waUserId}@whatsapp.inculcate.local`, `WhatsApp ${body.phone}`, body.code)
        .run();
      const refId = newId("rf");
      await c.env.DB.prepare(
        `INSERT INTO referrals (id, code, influencer_id, referred_user_id, signup_at, status)
         VALUES (?, ?, ?, ?, datetime('now'), 'signed_up')`,
      )
        .bind(refId, body.code, link.influencer_id, waUserId)
        .run();
      referral = { id: refId, code: body.code, influencer_id: link.influencer_id, status: "signed_up" };
    }
  }

  if (!referral) {
    return c.json({ ok: true, data: { attributed: false, reason: "no_referral" } });
  }
  if (referral.status === "converted") {
    return c.json({ ok: true, data: { attributed: false, alreadyConverted: true } });
  }

  const commissionInr = await resolveCommissionInr(
    c.env,
    referral.influencer_id,
    productType,
  );

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE referrals SET status='converted', conversion_at=datetime('now') WHERE id=?`,
    ).bind(referral.id),
    c.env.DB.prepare(
      `INSERT INTO commissions (id, referral_id, influencer_id, amount, status)
       VALUES (?, ?, ?, ?, 'pending')`,
    ).bind(newId("cm"), referral.id, referral.influencer_id, commissionInr),
    c.env.DB.prepare(
      `INSERT INTO notifications (id, user_id, type, payload_json)
       SELECT ?, user_id, 'conversion', json_object('amount', ?, 'code', ?, 'productType', ?)
       FROM influencers WHERE id = ?`,
    ).bind(newId("nt"), commissionInr, referral.code, productType, referral.influencer_id),
  ]);

  return c.json({
    ok: true,
    data: { attributed: true, commission: commissionInr, productType, currency: "INR" },
  });
});

// Refund webhook — reverse the conversion within clawback window.
app.post("/api/internal/track-refund", async (c) => {
  if (c.env.APP_ENV === "prod") {
    const got = c.req.header("x-internal-secret");
    if (!got || got !== c.env.JWT_SECRET) {
      return c.json({ error: true, code: "forbidden" }, 403);
    }
  }
  const body = (await c.req.json()) as { userId: string };
  const { refundClawbackDays } = businessConstants(c.env);

  const referral = await c.env.DB.prepare(
    `SELECT id, conversion_at FROM referrals WHERE referred_user_id = ? AND status = 'converted'`,
  )
    .bind(body.userId)
    .first<{ id: string; conversion_at: string }>();
  if (!referral) return c.json({ ok: true, data: { reversed: false } });

  const conversionMs = Date.parse(referral.conversion_at);
  const ageDays = (Date.now() - conversionMs) / (24 * 60 * 60 * 1000);
  if (ageDays > refundClawbackDays) {
    return c.json({ ok: true, data: { reversed: false, outsideWindow: true } });
  }

  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE referrals SET status='refunded', refund_at=datetime('now') WHERE id=?`,
    ).bind(referral.id),
    c.env.DB.prepare(
      `UPDATE commissions SET status='reversed', reversed_at=datetime('now') WHERE referral_id=?`,
    ).bind(referral.id),
  ]);

  return c.json({ ok: true, data: { reversed: true } });
});

export default app;
