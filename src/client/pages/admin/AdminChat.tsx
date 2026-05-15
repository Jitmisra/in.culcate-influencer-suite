import { type FormEvent, useEffect, useState } from "react";
import { Megaphone, Pin, Shield, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { formatDateTimeIST, formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

interface AdminMessage {
  id: string;
  sender_id: string;
  sender_name: string | null;
  sender_email: string | null;
  sender_role: string | null;
  body: string;
  is_pinned: number;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
}

interface ModEvent {
  id: string;
  action: string;
  reason: string | null;
  metadata: string | null;
  created_at: string;
  actor_admin_id: string;
  actor_name: string | null;
  actor_email: string | null;
  target_user_id: string | null;
  target_user_name: string | null;
  target_user_email: string | null;
  target_message_id: string | null;
}

export function AdminChat() {
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [modlog, setModlog] = useState<ModEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [annBody, setAnnBody] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<"messages" | "audit">("messages");

  async function load() {
    const [m, l] = await Promise.all([
      api.get<AdminMessage[]>("/api/admin/chat/messages?limit=100"),
      api.get<ModEvent[]>("/api/admin/chat/moderation-log"),
    ]);
    setMessages(m);
    setModlog(l);
  }
  useEffect(() => {
    void load();
  }, []);

  async function announce(e: FormEvent) {
    e.preventDefault();
    if (!annBody.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.post("/api/admin/announcements", { body: annBody });
      setAnnBody("");
      setMsg("Announcement pinned");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMsg(id: string) {
    const reason = prompt("Reason for delete (optional)?") ?? undefined;
    await api.post("/api/admin/chat/messages/delete", { messageId: id, reason });
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Chat moderation</h2>
        <p className="text-ink/55 text-sm mt-1">
          Pin announcements, delete any message in the global room, and audit every moderation action.
        </p>
      </div>

      <Card>
        <CardHeader title="Pin an announcement" subtitle="Replaces the current pinned message and broadcasts live." />
        <CardBody>
          <form onSubmit={announce} className="space-y-3">
            <textarea
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              rows={3}
              maxLength={2000}
              className="w-full rounded-xl border border-ink/10 bg-white p-3 text-sm"
              placeholder="📢 Big news for the community…"
            />
            <div className="flex items-center justify-between text-xs text-ink/45">
              <span>{annBody.length} / 2000</span>
              <div className="flex items-center gap-3">
                {msg && <span className="text-ink/60">{msg}</span>}
                <Button type="submit" isLoading={busy} leftIcon={<Megaphone size={14} />}>
                  Pin announcement
                </Button>
              </div>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="flex gap-1 border-b border-ink/10">
        {([
          { key: "messages", label: "All messages" },
          { key: "audit", label: "Moderation log" },
        ] as const).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "px-4 py-2 text-sm font-semibold -mb-px border-b-2 transition-colors",
              tab === t.key ? "border-lotus text-ink" : "border-transparent text-ink/55 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "messages" ? (
        <Card>
          <CardHeader title={`Latest ${messages.length} messages`} />
          <CardBody>
            {messages.length === 0 ? (
              <p className="text-sm text-ink/50 py-4">No messages.</p>
            ) : (
              <ul className="divide-y divide-ink/5">
                {messages.map((m) => (
                  <li key={m.id} className="py-3 flex items-start gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-petal-gradient text-white text-sm font-semibold">
                      {m.sender_name?.[0]?.toUpperCase() ?? "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-ink/55 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-ink">{m.sender_name ?? "Unknown"}</span>
                        <span className="text-ink/40">{m.sender_email}</span>
                        {m.sender_role === "super_admin" && <Badge tone="brand">admin</Badge>}
                        {m.is_pinned === 1 && (
                          <Badge tone="warning"><Pin size={10} /> pinned</Badge>
                        )}
                        {m.deleted_at && <Badge tone="danger">deleted</Badge>}
                        <span className="text-ink/40">· {formatRelative(m.created_at)}</span>
                      </div>
                      <div
                        className={cn(
                          "mt-1 text-sm text-ink break-words",
                          m.deleted_at && "italic text-ink/40 line-through",
                        )}
                      >
                        {m.body}
                      </div>
                    </div>
                    {!m.deleted_at && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteMsg(m.id)}
                        leftIcon={<Trash2 size={12} />}
                      >
                        Delete
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Audit log" subtitle="Every admin moderation action, newest first" />
          <CardBody>
            {modlog.length === 0 ? (
              <p className="text-sm text-ink/50 py-4">No moderation actions yet.</p>
            ) : (
              <ul className="divide-y divide-ink/5">
                {modlog.map((e) => (
                  <li key={e.id} className="py-3 flex items-start gap-3 text-sm">
                    <Shield size={14} className="mt-0.5 text-lotus" />
                    <div className="flex-1">
                      <div className="text-ink">
                        <span className="font-semibold">{e.actor_name ?? e.actor_email ?? "admin"}</span>{" "}
                        <span className="text-ink/55">→ </span>
                        <Badge tone="info">{e.action}</Badge>
                        {e.target_user_name && (
                          <> on <span className="font-semibold">{e.target_user_name}</span></>
                        )}
                        {e.target_message_id && (
                          <> on msg <code className="text-xs text-ink/55">{e.target_message_id.slice(0, 12)}…</code></>
                        )}
                      </div>
                      {e.reason && <div className="text-xs text-ink/55 mt-0.5">Reason: {e.reason}</div>}
                      {e.metadata && (
                        <div className="text-[11px] text-ink/45 mt-0.5 font-mono">{e.metadata}</div>
                      )}
                    </div>
                    <div className="text-[11px] text-ink/45 whitespace-nowrap">
                      {formatDateTimeIST(e.created_at)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
