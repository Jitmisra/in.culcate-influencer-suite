import { Hono } from "hono";
import { z } from "zod";
import { zValidator } from "@hono/zod-validator";
import { getCookie } from "hono/cookie";
import type { Env } from "../lib/env";
import { hashPassword, newId, verifyPassword } from "../lib/crypto";
import {
  clearAuthCookies,
  issueSession,
  readClaims,
  requireAuth,
} from "../lib/auth";

const app = new Hono<{ Bindings: Env }>();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(80).optional(),
  invitationToken: z.string().optional(),
});

app.post("/signup", zValidator("json", signupSchema), async (c) => {
  const { email, password, displayName, invitationToken } = c.req.valid("json");
  const lowered = email.toLowerCase().trim();

  const existing = await c.env.DB.prepare(
    "SELECT id FROM users WHERE email = ?",
  )
    .bind(lowered)
    .first();
  if (existing) {
    return c.json(
      { error: true, code: "email_taken", message: "An account already exists with that email." },
      409,
    );
  }

  const hash = await hashPassword(password);
  const userId = newId("u");
  const influencerId = newId("inf");

  // Read the attribution cookie (set by /r/:code on first click).
  const refCode = getCookie(c, "inc_ref");
  let referredByInfluencer: { id: string; code: string } | null = null;
  if (refCode) {
    const row = await c.env.DB.prepare(
      `SELECT rc.code, rc.influencer_id AS id FROM referral_codes rc WHERE rc.code = ? AND rc.is_active = 1`,
    )
      .bind(refCode)
      .first<{ id: string; code: string }>();
    if (row) referredByInfluencer = row;
  }

  const writes = [
    c.env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, role, email_verified, referrer_code)
       VALUES (?, ?, ?, ?, 'influencer', 0, ?)`,
    ).bind(userId, lowered, hash, displayName ?? null, refCode ?? null),
    c.env.DB.prepare(
      `INSERT INTO influencers (id, user_id, status) VALUES (?, ?, 'pending')`,
    ).bind(influencerId, userId),
  ];
  if (referredByInfluencer) {
    writes.push(
      c.env.DB.prepare(
        `INSERT INTO referrals (id, code, influencer_id, referred_user_id) VALUES (?, ?, ?, ?)`,
      ).bind(newId("ref"), referredByInfluencer.code, referredByInfluencer.id, userId),
    );
  }
  await c.env.DB.batch(writes);

  // TODO: send verification email; in dev we auto-approve via admin console.

  await issueSession(c, {
    sub: userId,
    email: lowered,
    role: "influencer",
    influencer_id: influencerId,
    influencer_status: "pending",
  });

  return c.json({
    ok: true,
    data: {
      id: userId,
      email: lowered,
      role: "influencer",
      influencerId,
      status: "pending",
    },
  });
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

app.post("/login", zValidator("json", loginSchema), async (c) => {
  const { email, password } = c.req.valid("json");
  const lowered = email.toLowerCase().trim();

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.password_hash, u.display_name, u.avatar_url, u.role,
            i.id AS influencer_id, i.status AS influencer_status
       FROM users u
       LEFT JOIN influencers i ON i.user_id = u.id
       WHERE u.email = ?`,
  )
    .bind(lowered)
    .first<{
      id: string;
      email: string;
      password_hash: string | null;
      display_name: string | null;
      avatar_url: string | null;
      role: string;
      influencer_id: string | null;
      influencer_status: string | null;
    }>();

  if (!row || !row.password_hash) {
    return c.json(
      { error: true, code: "invalid_credentials", message: "Wrong email or password." },
      401,
    );
  }

  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) {
    return c.json(
      { error: true, code: "invalid_credentials", message: "Wrong email or password." },
      401,
    );
  }

  await issueSession(c, {
    sub: row.id,
    email: row.email,
    role: row.role as never,
    influencer_id: row.influencer_id ?? undefined,
    influencer_status: row.influencer_status ?? undefined,
  });

  return c.json({
    ok: true,
    data: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      role: row.role,
      influencerId: row.influencer_id,
      status: row.influencer_status,
    },
  });
});

app.post("/logout", async (c) => {
  clearAuthCookies(c);
  return c.json({ ok: true, data: { loggedOut: true } });
});

app.get("/me", requireAuth(), async (c) => {
  const claims = await readClaims(c);
  if (!claims) return c.json({ error: true, code: "unauthorized" }, 401);

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.display_name, u.avatar_url, u.role,
            i.id AS influencer_id, i.status AS influencer_status, i.full_name,
            i.upi_id, i.mobile, i.pan
       FROM users u
       LEFT JOIN influencers i ON i.user_id = u.id
       WHERE u.id = ?`,
  )
    .bind(claims.sub)
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: true, code: "not_found" }, 404);

  return c.json({
    ok: true,
    data: {
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      role: row.role,
      influencerId: row.influencer_id,
      status: row.influencer_status,
      kyc: {
        fullName: row.full_name,
        upiId: row.upi_id,
        mobile: row.mobile,
        pan: row.pan,
      },
    },
  });
});

// PAN format validates only when a non-empty value is provided.
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const optional = (s: any) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), s.optional());

const kycSchema = z.object({
  fullName: z.string().min(1).max(120),
  mobile: z.string().min(7).max(20),
  pan: optional(
    z.string().refine((s) => panRegex.test(s.toUpperCase()), {
      message: "PAN must look like ABCDE1234F",
    }),
  ),
  upiId: optional(z.string().min(3).max(120)),
  bankAccount: optional(z.string().min(4).max(40)),
  bankIfsc: optional(z.string().min(4).max(20)),
  address: optional(z.string().max(400)),
  socialHandles: z
    .object({
      instagram: optional(z.string().max(80)),
      youtube: optional(z.string().max(80)),
      x: optional(z.string().max(80)),
    })
    .optional(),
});

app.post(
  "/kyc",
  requireAuth(),
  zValidator("json", kycSchema, (result, c) => {
    if (!result.success) {
      const issue = result.error.issues[0];
      return c.json(
        {
          error: true,
          code: "invalid_input",
          message: `${issue?.path.join(".")}: ${issue?.message ?? "invalid"}`,
        },
        400,
      );
    }
  }),
  async (c) => {
  const claims = await readClaims(c);
  if (!claims) return c.json({ error: true, code: "unauthorized" }, 401);
  const data = c.req.valid("json");

  await c.env.DB.prepare(
    `UPDATE influencers SET full_name=?, pan=?, mobile=?, upi_id=?, bank_account=?, bank_ifsc=?,
            address=?, social_handles=?, updated_at=datetime('now'),
            kyc_submitted_at = COALESCE(kyc_submitted_at, datetime('now'))
       WHERE user_id=?`,
  )
    .bind(
      data.fullName,
      data.pan || null,
      data.mobile,
      data.upiId || null,
      data.bankAccount || null,
      data.bankIfsc || null,
      data.address || null,
      data.socialHandles ? JSON.stringify(data.socialHandles) : null,
      claims.sub,
    )
    .run();

  return c.json({ ok: true, data: { saved: true } });
});

export default app;
