import type { Context, Next } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { Env } from "./env";
import { verifyJWT, signJWT } from "./crypto";
import type { UserRole, AuthUser } from "@shared/types";

export interface JwtClaims extends Record<string, unknown> {
  sub: string;             // user id
  email: string;
  role: UserRole;
  influencer_id?: string;
  influencer_status?: string;
}

const ACCESS_TTL_SECONDS = 60 * 15;          // 15m
const REFRESH_TTL_SECONDS = 60 * 60 * 24 * 30; // 30d
const ACCESS_COOKIE = "inc_at";
const REFRESH_COOKIE = "inc_rt";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCtx = Context<any>;

export async function issueSession(
  c: AnyCtx,
  claims: JwtClaims,
  refreshTokenId?: string,
): Promise<{ access: string; refresh: string }> {
  const secret = requireSecret(c.env);
  const access = await signJWT({ ...claims }, secret, ACCESS_TTL_SECONDS);
  const refresh = await signJWT(
    { sub: claims.sub, jti: refreshTokenId, kind: "refresh" },
    secret,
    REFRESH_TTL_SECONDS,
  );

  setAuthCookies(c, access, refresh);
  return { access, refresh };
}

export function setAuthCookies(
  c: AnyCtx,
  access: string,
  refresh: string,
) {
  const isProd = c.env.APP_ENV === "prod";
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: "Lax" as const,
    domain: isProd ? c.env.SESSION_COOKIE_DOMAIN : undefined,
    path: "/",
  };
  setCookie(c, ACCESS_COOKIE, access, { ...cookieOpts, maxAge: ACCESS_TTL_SECONDS });
  setCookie(c, REFRESH_COOKIE, refresh, { ...cookieOpts, maxAge: REFRESH_TTL_SECONDS });
}

export function clearAuthCookies(c: AnyCtx) {
  deleteCookie(c, ACCESS_COOKIE, { path: "/" });
  deleteCookie(c, REFRESH_COOKIE, { path: "/" });
}

export async function readClaims(c: AnyCtx): Promise<JwtClaims | null> {
  const secret = requireSecret(c.env);

  const bearer = c.req.header("authorization");
  let token: string | undefined;
  if (bearer?.toLowerCase().startsWith("bearer ")) token = bearer.slice(7);
  if (!token) token = getCookie(c, ACCESS_COOKIE);
  if (!token) return null;

  return await verifyJWT<JwtClaims>(token, secret);
}

export function requireSecret(env: Env): string {
  // In dev, fall back to a fixed string so engineers can run without setting
  // up secrets immediately. In prod, the secret MUST be set.
  if (env.JWT_SECRET) return env.JWT_SECRET;
  if (env.APP_ENV !== "prod") return "dev-only-do-not-use-in-prod";
  throw new Error("JWT_SECRET is not configured for this environment");
}

// ---------- Middleware ----------

export function requireAuth() {
  return async (c: Context<{ Bindings: Env; Variables: { user: AuthUser } }>, next: Next) => {
    const claims = await readClaims(c);
    if (!claims) {
      return c.json({ error: true, code: "unauthorized", message: "Not signed in" }, 401);
    }
    c.set("user", {
      id: claims.sub,
      email: claims.email,
      displayName: null,
      avatarUrl: null,
      role: claims.role,
      influencerId: claims.influencer_id,
    });
    await next();
  };
}

export function requireRole(role: UserRole) {
  return async (c: Context<{ Bindings: Env; Variables: { user: AuthUser } }>, next: Next) => {
    const user = c.get("user");
    if (!user || user.role !== role) {
      return c.json({ error: true, code: "forbidden", message: "Insufficient permissions" }, 403);
    }
    await next();
  };
}

export function requireApprovedInfluencer() {
  return async (c: Context<{ Bindings: Env; Variables: { user: AuthUser } }>, next: Next) => {
    const user = c.get("user");
    if (!user || user.role !== "influencer") {
      return c.json({ error: true, code: "forbidden", message: "Influencer access required" }, 403);
    }
    // Verify status from DB (claims may be stale after status change)
    const row = await c.env.DB.prepare(
      "SELECT id, status FROM influencers WHERE user_id = ?",
    )
      .bind(user.id)
      .first<{ id: string; status: string }>();
    if (!row) {
      return c.json({ error: true, code: "no_profile", message: "Complete onboarding first" }, 403);
    }
    if (row.status !== "approved") {
      return c.json(
        { error: true, code: "pending_approval", message: `Account is ${row.status}` },
        403,
      );
    }
    c.set("user", { ...user, influencerId: row.id, status: row.status as never });
    await next();
  };
}
