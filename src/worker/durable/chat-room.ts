import type { Env } from "../lib/env";
import { newId } from "../lib/crypto";
import type { JwtClaims } from "../lib/auth";
import type { ChatMessage, WSClientMessage, WSServerMessage } from "@shared/types";

interface ConnectionMeta {
  ws: WebSocket;
  userId: string;
  displayName: string;
  role: "influencer" | "super_admin" | "subscriber";
}

function readForwardedClaims(req: Request): JwtClaims | null {
  const raw = req.headers.get("x-inc-user");
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw)) as JwtClaims;
  } catch {
    return null;
  }
}

// Single global community room. The DO holds the live WS connections; persistence
// is in D1 (chat_messages). State.storage is used only for the pinned-message ID.
export class ChatRoom {
  private state: DurableObjectState;
  private env: Env;
  private connections: Map<string, ConnectionMeta> = new Map();

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/broadcast") {
      const payload = (await request.json()) as { id: string; body: string; senderId: string; isPinned?: boolean };
      const msg = await this.hydrateMessage(payload.id, {
        body: payload.body,
        senderId: payload.senderId,
        isPinned: payload.isPinned ?? false,
      });
      this.broadcast({ type: "message", message: msg });
      return new Response("ok");
    }

    if (url.pathname === "/broadcast-delete") {
      const payload = (await request.json()) as { messageId: string };
      this.broadcast({ type: "delete", messageId: payload.messageId });
      return new Response("ok");
    }

    const upgrade = request.headers.get("upgrade");
    if (upgrade !== "websocket") {
      return new Response("expected websocket", { status: 426 });
    }

    const claims = readForwardedClaims(request);
    if (!claims) {
      return new Response("unauthorized", { status: 401 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    await this.handleSession(server, claims);
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleSession(ws: WebSocket, claims: JwtClaims) {
    ws.accept();
    const connId = newId("conn");

    // Resolve identity once at handshake — no token round-trip needed.
    const userRow = await this.env.DB.prepare(
      `SELECT u.id, u.role, COALESCE(u.display_name, u.email) AS name,
              i.status AS inf_status
         FROM users u
         LEFT JOIN influencers i ON i.user_id = u.id
        WHERE u.id = ?`,
    )
      .bind(claims.sub)
      .first<{ id: string; role: string; name: string; inf_status: string | null }>();

    if (!userRow) {
      this.sendError(ws, "user_not_found");
      ws.close(1008, "user_not_found");
      return;
    }
    if (userRow.role === "influencer" && userRow.inf_status !== "approved") {
      this.sendError(ws, "pending_approval");
      ws.close(1008, "pending_approval");
      return;
    }

    const meta: ConnectionMeta = {
      ws,
      userId: userRow.id,
      displayName: userRow.name,
      role: userRow.role as never,
    };
    this.connections.set(connId, meta);

    // Send initial state — pinned message + presence
    const pinnedRow = await this.env.DB.prepare(
      `SELECT id, sender_id, body, attachment_url, created_at FROM chat_messages
        WHERE is_pinned = 1 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`,
    ).first<{ id: string; sender_id: string; body: string; attachment_url: string | null; created_at: string }>();

    const pinned = pinnedRow
      ? await this.hydrateMessage(pinnedRow.id, {
          body: pinnedRow.body,
          senderId: pinnedRow.sender_id,
          isPinned: true,
          attachmentUrl: pinnedRow.attachment_url,
          createdAt: pinnedRow.created_at,
        })
      : null;

    this.send(ws, {
      type: "ready",
      presence: [...this.connections.values()].map((m) => ({
        userId: m.userId,
        displayName: m.displayName,
        role: m.role,
      })),
      pinned,
    });
    this.broadcastPresence();

    ws.addEventListener("message", async (ev) => {
      let msg: WSClientMessage;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        this.sendError(ws, "bad_json");
        return;
      }

      // Legacy clients may still send a hello — accept and ignore it.
      if (msg.type === "hello") return;

      if (msg.type === "message") {
        if (!msg.body || msg.body.length > 2000) {
          this.sendError(ws, "invalid_body");
          return;
        }
        const id = newId("msg");
        await this.env.DB.prepare(
          `INSERT INTO chat_messages (id, sender_id, body, attachment_url) VALUES (?, ?, ?, ?)`,
        )
          .bind(id, meta.userId, msg.body, msg.attachmentUrl ?? null)
          .run();
        const hydrated = await this.hydrateMessage(id, {
          body: msg.body,
          senderId: meta.userId,
          attachmentUrl: msg.attachmentUrl ?? null,
        });

        // @mention parsing → notifications
        const mentions = [...msg.body.matchAll(/@([a-zA-Z0-9_.-]+)/g)].map((m) => m[1]);
        if (mentions.length > 0) {
          const placeholders = mentions.map(() => "?").join(",");
          const recipients = await this.env.DB.prepare(
            `SELECT id FROM users WHERE display_name IN (${placeholders}) OR email IN (${placeholders})`,
          )
            .bind(...mentions, ...mentions)
            .all<{ id: string }>();
          for (const r of recipients.results) {
            if (r.id === meta.userId) continue;
            await this.env.DB.prepare(
              `INSERT INTO notifications (id, user_id, type, payload_json)
               VALUES (?, ?, 'mention', json_object('messageId', ?, 'from', ?))`,
            )
              .bind(newId("nt"), r.id, id, meta.displayName)
              .run();
          }
        }

        this.broadcast({ type: "message", message: hydrated });
        return;
      }

      if (msg.type === "delete") {
        // Author soft-delete within 5min, or admin any time.
        const row = await this.env.DB.prepare(
          "SELECT sender_id, created_at FROM chat_messages WHERE id = ?",
        )
          .bind(msg.messageId)
          .first<{ sender_id: string; created_at: string }>();
        if (!row) return;
        const ageSec = (Date.now() - Date.parse(row.created_at)) / 1000;
        const allowed = (row.sender_id === meta.userId && ageSec <= 300) || meta.role === "super_admin";
        if (!allowed) {
          this.sendError(ws, "not_allowed");
          return;
        }
        await this.env.DB.prepare(
          `UPDATE chat_messages SET deleted_at = datetime('now'), deleted_by = ? WHERE id = ?`,
        )
          .bind(meta.userId, msg.messageId)
          .run();
        this.broadcast({ type: "delete", messageId: msg.messageId });
        return;
      }

      if (msg.type === "typing") {
        for (const conn of this.connections.values()) {
          if (conn.ws === ws) continue;
          this.send(conn.ws, {
            type: "typing",
            userId: meta.userId,
            displayName: meta.displayName,
            on: msg.on,
          });
        }
      }
    });

    ws.addEventListener("close", () => {
      this.connections.delete(connId);
      this.broadcastPresence();
    });
    ws.addEventListener("error", () => {
      this.connections.delete(connId);
      this.broadcastPresence();
    });
  }

  private async hydrateMessage(
    id: string,
    base: { body: string; senderId: string; attachmentUrl?: string | null; isPinned?: boolean; createdAt?: string },
  ): Promise<ChatMessage> {
    const userRow = await this.env.DB.prepare(
      `SELECT u.id, u.role, u.avatar_url,
              COALESCE(u.display_name, u.email) AS name
         FROM users u WHERE u.id = ?`,
    )
      .bind(base.senderId)
      .first<{ id: string; role: string; avatar_url: string | null; name: string }>();

    return {
      id,
      senderId: base.senderId,
      senderName: userRow?.name ?? "Anonymous",
      senderAvatar: userRow?.avatar_url ?? null,
      senderRole: (userRow?.role as never) ?? "influencer",
      body: base.body,
      attachmentUrl: base.attachmentUrl ?? null,
      isPinned: base.isPinned ?? false,
      createdAt: base.createdAt ?? new Date().toISOString(),
      deletedAt: null,
    };
  }

  private broadcastPresence() {
    this.broadcast({
      type: "presence",
      presence: [...this.connections.values()].map((m) => ({
        userId: m.userId,
        displayName: m.displayName,
        role: m.role,
      })),
    });
  }

  private broadcast(msg: WSServerMessage) {
    const payload = JSON.stringify(msg);
    for (const conn of this.connections.values()) {
      try {
        conn.ws.send(payload);
      } catch {
        // Connection dead; will clean up on close event
      }
    }
  }

  private send(ws: WebSocket, msg: WSServerMessage) {
    ws.send(JSON.stringify(msg));
  }

  private sendError(ws: WebSocket, code: string, detail?: string) {
    this.send(ws, { type: "error", code, detail });
  }
}
