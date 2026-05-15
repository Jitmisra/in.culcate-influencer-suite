import { Hono } from "hono";
import type { Env } from "../lib/env";
import { readClaims, requireAuth } from "../lib/auth";
import type { AuthUser, ChatMessage } from "@shared/types";

const app = new Hono<{ Bindings: Env; Variables: { user: AuthUser } }>();

// Paginated history. The WS connection handles live updates.
app.get("/messages", requireAuth(), async (c) => {
  const before = c.req.query("before");
  const limit = Math.min(Number(c.req.query("limit") ?? 50), 100);
  const where = before ? "WHERE m.created_at < ?" : "";
  const stmt = c.env.DB.prepare(
    `SELECT m.id, m.sender_id, m.body, m.attachment_url, m.is_pinned, m.deleted_at, m.created_at,
            COALESCE(u.display_name, u.email) AS sender_name,
            u.avatar_url AS sender_avatar,
            u.role AS sender_role
       FROM chat_messages m
       LEFT JOIN users u ON u.id = m.sender_id
       ${where}
       ORDER BY m.created_at DESC
       LIMIT ?`,
  );
  const rows = before
    ? await stmt.bind(before, limit).all()
    : await stmt.bind(limit).all();

  const data: ChatMessage[] = (rows.results as Array<{
    id: string; sender_id: string; body: string; attachment_url: string | null;
    is_pinned: number; deleted_at: string | null; created_at: string;
    sender_name: string | null; sender_avatar: string | null; sender_role: string | null;
  }>).map((r) => ({
    id: r.id,
    senderId: r.sender_id,
    senderName: r.sender_name ?? "Unknown",
    senderAvatar: r.sender_avatar,
    senderRole: (r.sender_role as never) ?? "influencer",
    body: r.deleted_at ? "[message removed]" : r.body,
    attachmentUrl: r.deleted_at ? null : r.attachment_url,
    isPinned: Boolean(r.is_pinned),
    createdAt: r.created_at,
    deletedAt: r.deleted_at,
  }));

  return c.json({ ok: true, data });
});

// WS upgrade — validates the HttpOnly auth cookie at the worker edge, then
// forwards into the global Durable Object with the user's identity attached
// as a trusted internal header. Browsers can't expose HttpOnly cookies to JS,
// so the DO can't read them itself — this is the cleanest split.
app.get("/ws", async (c) => {
  if (c.req.header("upgrade") !== "websocket") {
    return c.json({ error: true, code: "expected_ws" }, 426);
  }
  const claims = await readClaims(c);
  if (!claims) {
    return c.json({ error: true, code: "unauthorized" }, 401);
  }

  const id = c.env.CHAT_ROOM.idFromName("global");
  const stub = c.env.CHAT_ROOM.get(id);

  // Forward with the claims serialized in a header the DO trusts.
  const fwd = new Request(c.req.raw, {
    headers: new Headers(c.req.raw.headers),
  });
  fwd.headers.set("x-inc-user", encodeURIComponent(JSON.stringify(claims)));
  return stub.fetch(fwd);
});

export default app;
