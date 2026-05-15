import type { Context, Next } from "hono";
import type { Env } from "./env";

// Simple fixed-window rate limiter backed by KV. Granular enough for PRD §10
// ("100 req/min/user", "60 req/min/IP on /r"). Not a strict atomic counter —
// KV is eventually consistent — but acceptable for click-flood deterrence.
export function rateLimit(opts: { keyer: (c: Context<{ Bindings: Env }>) => string; limit: number; windowSec: number }) {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    const bucket = `${opts.keyer(c)}:${Math.floor(Date.now() / 1000 / opts.windowSec)}`;
    const cur = await c.env.KV.get(bucket);
    const count = cur ? Number(cur) + 1 : 1;
    await c.env.KV.put(bucket, String(count), { expirationTtl: opts.windowSec + 5 });
    if (count > opts.limit) {
      return c.json(
        { error: true, code: "rate_limited", message: "Too many requests" },
        429,
      );
    }
    await next();
  };
}

export function ipFromRequest(c: Context): string {
  return (
    c.req.header("cf-connecting-ip") ??
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ??
    "0.0.0.0"
  );
}
