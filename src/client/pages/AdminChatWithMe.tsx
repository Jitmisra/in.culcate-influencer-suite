import { type FormEvent, useEffect, useRef, useState } from "react";
import { Send, HeadphonesIcon } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

type Message = {
  id: string;
  sender_role: "admin" | "influencer";
  sender_name: string | null;
  body: string;
  deleted_at: string | null;
  created_at: string;
};

export function AdminChatWithMe() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const data = await api.get<{ threadId: string; messages: Message[] }>(
        "/api/influencer/admin-thread",
      );
      setMessages(data.messages);
      setTimeout(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }), 50);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to load.");
    }
  }
  useEffect(() => {
    void load();
    // Poll every 10s while the page is open. Cheap, keeps the conversation fresh.
    const t = setInterval(() => void load(), 10000);
    return () => clearInterval(t);
  }, []);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    setBusy(true);
    try {
      await api.post("/api/influencer/admin-thread/messages", { body });
      await load();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Send failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <header>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <HeadphonesIcon className="h-5 w-5 text-marigold" /> Talk to admin
        </h1>
        <p className="text-sm text-ink/60">
          Private 1:1 chat with the Inculcate team — for account questions, payout issues, or anything not suited for the public community.
        </p>
      </header>

      {err && <div className="rounded-xl border border-rose-400/30 bg-rose-50 px-4 py-2 text-xs text-rose-700">{err}</div>}

      <Card>
        <CardHeader title="Conversation" subtitle="Replies are usually within 24h on business days." />
        <CardBody className="flex flex-col h-[560px] p-0">
          <div ref={scrollRef} className="grow overflow-y-auto px-4 py-3 space-y-3">
            {messages.length === 0 && (
              <div className="text-sm text-ink/40 italic">No messages yet — send the first one below.</div>
            )}
            {messages.map((m) => (
              <div
                key={m.id}
                className={cn(
                  "flex flex-col max-w-[80%] gap-1",
                  m.sender_role === "influencer" ? "ml-auto items-end" : "items-start",
                )}
              >
                <div
                  className={cn(
                    "rounded-2xl px-3 py-2 text-sm",
                    m.sender_role === "influencer"
                      ? "bg-marigold text-ink"
                      : "bg-ink/5 text-ink",
                    m.deleted_at && "opacity-40 italic",
                  )}
                >
                  {m.deleted_at ? "[removed by admin]" : m.body}
                </div>
                <div className="text-[10px] text-ink/40">
                  {m.sender_role === "admin" ? "Inculcate team" : "You"} · {new Date(m.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={send} className="border-t border-ink/10 p-3 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Type a message…"
              className="grow rounded-xl border border-ink/15 bg-white px-4 py-2 text-sm text-ink placeholder:text-ink/30 outline-none focus:border-ink/30"
            />
            <Button type="submit" disabled={busy || !draft.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
