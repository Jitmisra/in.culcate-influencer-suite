import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import type { Env } from "./lib/env";

import authRoutes from "./routes/auth";
import influencerRoutes from "./routes/influencer";
import adminRoutes from "./routes/admin";
import referralRoutes from "./routes/referral";
import chatRoutes from "./routes/chat";

export { ChatRoom } from "./durable/chat-room";

const app = new Hono<{ Bindings: Env }>();

app.use("*", logger());
app.use(
  "/api/*",
  cors({
    origin: (origin) => origin ?? "*",
    credentials: true,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  }),
);

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    data: {
      service: "inculcate-influencer-suite",
      env: c.env.APP_ENV,
      now: new Date().toISOString(),
    },
  }),
);

// Public business config (safe values for the client to read at runtime).
app.get("/api/config", (c) =>
  c.json({
    ok: true,
    data: {
      appBaseUrl: c.env.APP_BASE_URL,
      commissionInr: Number(c.env.COMMISSION_AMOUNT_INR || 50),
      subscriptionInr: Number(c.env.SUBSCRIPTION_PRICE_INR || 90),
      minPayoutInr: Number(c.env.MIN_PAYOUT_THRESHOLD_INR || 100),
      attributionWindowDays: Number(c.env.ATTRIBUTION_WINDOW_DAYS || 30),
      refundClawbackDays: Number(c.env.REFUND_CLAWBACK_DAYS || 7),
    },
  }),
);

app.route("/api/auth", authRoutes);
app.route("/api/influencer", influencerRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api/chat", chatRoutes);
app.route("/", referralRoutes);

app.onError((err, c) => {
  console.error("worker_error", err);
  return c.json(
    {
      error: true,
      code: "internal_error",
      message: err instanceof Error ? err.message : "Unknown error",
    },
    500,
  );
});

// SPA fallback — anything that's not /api or /r goes to the static client build.
app.all("*", async (c) => {
  if (c.req.path.startsWith("/api/") || c.req.path.startsWith("/r/")) {
    return c.json({ error: true, code: "not_found" }, 404);
  }
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: true, code: "spa_not_built" }, 404);
});

export default app;
