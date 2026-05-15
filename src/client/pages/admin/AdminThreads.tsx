import { type FormEvent, useEffect, useRef, useState } from "react";
import { Inbox, Send, Trash2, MessageSquare, RefreshCcw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

type ThreadRow = {
  id: string;
  influencer_id: string;
  last_message_at: string | null;
  last_sender_role: string | null;
  unread_admin: number;
  full_name: string | null;
  status: string;
  email: string;
};

type Message = {
  id: string;
  sender_role: "admin" | "influencer";
  sender_name: string | null;
  body: string;
  deleted_at: string | null;
  created_at: string;
};

export function AdminThreads() {
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [active, setActive] = useState<ThreadRow | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function loadThreads() {
    setLoadingThreads(true);
    try {
      const rows = await api.get<ThreadRow[]>("/api/admin/threads");
      setThreads(rows);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to load.");
    } finally {
      setLoadingThreads(false);
    }
  }
  useEffect(() => {
    void loadThreads();
  }, []);

  async function openThread(t: ThreadRow) {
    setActive(t);
    setMessages([]);
    setErr(null);
    try {
      const rows = await api.get<Message[]>(`/api/admin/threads/${t.id}/messages`);
      setMessages(rows);
      // Clear unread badge locally too
      setThreads((prev) => prev.map((x) => (x.id === t.id ? { ...x, unread_admin: 0 } : x)));
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 50);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to load thread.");
    }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!active || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    try {
      await api.post(`/api/admin/threads/${active.id}/messages`, { body });
      await openThread(active);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Send failed.");
    }
  }

  async function moderate(id: string) {
    if (!active) return;
    if (!confirm("Hide this message from the influencer? It stays in the audit log.")) return;
    try {
      await api.post(`/api/admin/threads/${active.id}/messages/${id}/delete`);
      await openThread(active);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Moderate failed.");
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Inbox className="h-5 w-5" /> Inbox</h1>
          <p className="text-sm text-cream/60">Private 1:1 conversations with each influencer.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void loadThreads()} disabled={loadingThreads}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </header>

      {err && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{err}</div>}

      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4">
        {/* Thread list */}
        <Card>
          <CardHeader title="Threads" />
          <CardBody className="p-0">
            <ul className="divide-y divide-cream/10">
              {threads.length === 0 && (
                <li className="px-4 py-6 text-xs text-cream/50">No conversations yet. Influencers can start one from their suite.</li>
              )}
              {threads.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => void openThread(t)}
                    className={cn(
                      "w-full text-left px-4 py-3 hover:bg-cream/5 transition flex items-start gap-3",
                      active?.id === t.id && "bg-cream/10",
                    )}
                  >
                    <div className="grow min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold truncate">{t.full_name ?? t.email}</span>
                        {t.unread_admin > 0 && (
                          <span className="ml-auto inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-marigold px-1.5 text-[10px] font-bold text-ink">
                            {t.unread_admin}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-cream/45 truncate">
                        {t.last_message_at ? new Date(t.last_message_at).toLocaleString() : "No messages yet"}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        {/* Active thread */}
        <Card>
          {!active ? (
            <CardBody className="grid place-items-center py-16 text-cream/40 text-sm">
              <div className="text-center">
                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                Pick a thread to read messages.
              </div>
            </CardBody>
          ) : (
            <>
              <CardHeader
                title={active.full_name ?? active.email}
                subtitle={`${active.email} · ${active.status}`}
              />
              <CardBody className="flex flex-col h-[520px] p-0">
                <div ref={scrollRef} className="grow overflow-y-auto px-4 py-3 space-y-3">
                  {messages.length === 0 && (
                    <div className="text-xs text-cream/40 italic">No messages yet — send one to start the conversation.</div>
                  )}
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "flex flex-col max-w-[80%] gap-1",
                        m.sender_role === "admin" ? "ml-auto items-end" : "items-start",
                      )}
                    >
                      <div
                        className={cn(
                          "rounded-2xl px-3 py-2 text-sm",
                          m.sender_role === "admin"
                            ? "bg-marigold text-ink"
                            : "bg-cream/10 text-cream",
                          m.deleted_at && "opacity-40 italic",
                        )}
                      >
                        {m.deleted_at ? "[deleted by admin]" : m.body}
                      </div>
                      <div className="text-[10px] text-cream/40 flex items-center gap-2">
                        <span>{m.sender_name ?? m.sender_role}</span>
                        <span>·</span>
                        <span>{new Date(m.created_at).toLocaleString()}</span>
                        {m.sender_role === "influencer" && !m.deleted_at && (
                          <>
                            <span>·</span>
                            <button
                              onClick={() => void moderate(m.id)}
                              className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-0.5"
                            >
                              <Trash2 className="h-3 w-3" />
                              Hide
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <form onSubmit={send} className="border-t border-cream/10 p-3 flex gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Reply as admin…"
                    className="grow rounded-xl border border-cream/15 bg-cream/5 px-4 py-2 text-sm text-cream placeholder:text-cream/30 outline-none focus:border-cream/30"
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </CardBody>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
