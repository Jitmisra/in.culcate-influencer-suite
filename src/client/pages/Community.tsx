import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Send, Pin, Trash2, Users, AlertTriangle } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ChatMessage, ChatPresence, WSServerMessage } from "@shared/types";

export function Community() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [presence, setPresence] = useState<ChatPresence[]>([]);
  const [pinned, setPinned] = useState<ChatMessage | null>(null);
  const [input, setInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  // Load history once
  useEffect(() => {
    void api
      .get<ChatMessage[]>("/api/chat/messages?limit=50")
      .then((m) => setMessages([...m].reverse()))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load messages"));
  }, []);

  // Open WebSocket — auth handshake via cookie + token in 'hello'.
  useEffect(() => {
    if (!user) return;
    if (user.status === "pending") return;

    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/api/chat/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      // No client-side hello needed — the Worker authenticated the upgrade
      // request via the HttpOnly cookie. The DO already knows who we are.
    };
    ws.onmessage = (ev) => {
      let msg: WSServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      switch (msg.type) {
        case "ready":
          setPresence(msg.presence);
          setPinned(msg.pinned);
          setConnected(true);
          break;
        case "message":
          if (msg.message.isPinned) setPinned(msg.message);
          setMessages((cur) => [...cur, msg.message]);
          break;
        case "delete":
          setMessages((cur) =>
            cur.map((m) =>
              m.id === msg.messageId
                ? { ...m, body: "[message removed]", deletedAt: new Date().toISOString() }
                : m,
            ),
          );
          break;
        case "presence":
          setPresence(msg.presence);
          break;
        case "error":
          setError(`${msg.code}${msg.detail ? `: ${msg.detail}` : ""}`);
          break;
      }
    };
    ws.onclose = () => setConnected(false);

    return () => {
      ws.close();
    };
  }, [user]);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const dedupedPresence = useMemo(() => {
    const seen = new Set<string>();
    return presence.filter((p) => {
      if (seen.has(p.userId)) return false;
      seen.add(p.userId);
      return true;
    });
  }, [presence]);

  function send(e: FormEvent) {
    e.preventDefault();
    const body = input.trim();
    if (!body || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (body.length > 2000) {
      setError("Message too long (max 2,000 chars).");
      return;
    }
    wsRef.current.send(
      JSON.stringify({
        type: "message",
        body,
        clientId: crypto.randomUUID(),
      }),
    );
    setInput("");
  }

  function softDelete(id: string) {
    if (!wsRef.current) return;
    wsRef.current.send(JSON.stringify({ type: "delete", messageId: id }));
  }

  if (user?.status === "pending") {
    return (
      <Card className="p-8 text-center">
        <AlertTriangle className="mx-auto text-sun-dark mb-3" />
        <h3 className="font-display text-xl text-ink">Community unlocks after approval</h3>
        <p className="text-ink/55 text-sm mt-1">
          Once your account is approved you'll join the global creator chat.
        </p>
      </Card>
    );
  }

  return (
    <div className="grid lg:grid-cols-[1fr_280px] gap-4 h-[calc(100vh-10rem)]">
      <Card className="flex flex-col overflow-hidden">
        {pinned && (
          <div className="border-b border-ink/5 bg-sun/10 p-3 text-sm flex items-start gap-2">
            <Pin size={14} className="text-sun-dark mt-1" />
            <div>
              <div className="font-semibold text-ink text-xs uppercase tracking-wider">Pinned · from {pinned.senderName}</div>
              <div className="text-ink/80">{pinned.body}</div>
            </div>
          </div>
        )}

        <div ref={listRef} className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => (
            <Message
              key={m.id}
              message={m}
              isMine={m.senderId === user?.id}
              canDelete={
                (m.senderId === user?.id &&
                  (Date.now() - Date.parse(m.createdAt)) / 1000 < 300) ||
                user?.role === "super_admin"
              }
              onDelete={() => softDelete(m.id)}
            />
          ))}
          {messages.length === 0 && (
            <div className="text-center text-ink/40 text-sm py-10">
              Be the first to say hi 👋
            </div>
          )}
        </div>

        <form onSubmit={send} className="border-t border-ink/5 p-3 flex gap-2">
          <input
            type="text"
            placeholder={connected ? "Share something with the community…" : "Connecting…"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            className="flex-1 h-11 rounded-xl bg-cream-100/60 px-4 text-sm text-ink placeholder:text-ink/40 focus:outline-none focus:ring-2 focus:ring-lotus/30 border border-transparent focus:border-lotus/40"
          />
          <Button type="submit" leftIcon={<Send size={14} />} disabled={!connected}>
            Send
          </Button>
        </form>

        {error && (
          <div className="px-4 py-2 bg-marigold/10 text-marigold-dark text-xs border-t border-marigold/20">
            {error}
          </div>
        )}
      </Card>

      <Card>
        <CardBody>
          <div className="flex items-center justify-between mb-3">
            <div className="font-display text-base flex items-center gap-2">
              <Users size={16} /> Online
            </div>
            <Badge tone={connected ? "success" : "neutral"}>
              {dedupedPresence.length}
            </Badge>
          </div>
          <ul className="space-y-2 max-h-[60vh] overflow-y-auto">
            {dedupedPresence.map((p) => (
              <li key={p.userId} className="flex items-center gap-2 text-sm">
                <div className="grid h-7 w-7 place-items-center rounded-full bg-petal-gradient text-white text-xs font-semibold">
                  {p.displayName[0]?.toUpperCase() ?? "I"}
                </div>
                <span className="truncate text-ink/80">{p.displayName}</span>
                {p.role === "super_admin" && <Badge tone="brand">admin</Badge>}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

function Message({
  message,
  isMine,
  canDelete,
  onDelete,
}: {
  message: ChatMessage;
  isMine: boolean;
  canDelete: boolean;
  onDelete: () => void;
}) {
  return (
    <div className={cn("flex gap-3", isMine && "flex-row-reverse")}>
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-petal-gradient text-white font-semibold text-sm">
        {message.senderName[0]?.toUpperCase()}
      </div>
      <div className={cn("max-w-[75%]", isMine && "items-end text-right")}>
        <div className="flex items-baseline gap-2 text-xs text-ink/55">
          <span className="font-semibold text-ink">{message.senderName}</span>
          {message.senderRole === "super_admin" && <Badge tone="brand">admin</Badge>}
          <span>· {formatRelative(message.createdAt)}</span>
        </div>
        <div
          className={cn(
            "mt-1 rounded-2xl px-3 py-2 text-sm break-words",
            isMine ? "bg-ink text-cream" : "bg-white border border-ink/5",
            message.deletedAt && "italic text-ink/40",
          )}
        >
          {message.body}
        </div>
        {canDelete && !message.deletedAt && (
          <button
            onClick={onDelete}
            className="mt-1 text-[11px] text-ink/40 hover:text-marigold-dark inline-flex items-center gap-1"
          >
            <Trash2 size={11} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

