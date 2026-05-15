import { useEffect, useRef, useState } from "react";
import { Bell, BellDot } from "lucide-react";
import { api } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

interface Notif {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const popRef = useRef<HTMLDivElement | null>(null);

  async function load() {
    try {
      const data = await api.get<Notif[]>("/api/influencer/notifications");
      setItems(data);
    } catch {
      // Not signed in or other transient — leave empty.
    }
  }

  useEffect(() => {
    void load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [open]);

  const unread = items.filter((i) => !i.read).length;

  async function markAllRead() {
    await api.post("/api/influencer/notifications/read");
    setItems((cur) => cur.map((i) => ({ ...i, read: true })));
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "relative grid h-9 w-9 place-items-center rounded-full bg-white shadow-card text-ink/60 hover:text-ink transition-colors",
          unread > 0 && "text-lotus",
        )}
        aria-label="Notifications"
      >
        {unread > 0 ? <BellDot size={16} /> : <Bell size={16} />}
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 grid h-4 min-w-4 px-1 place-items-center rounded-full bg-marigold text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={popRef}
          className="absolute right-0 top-12 z-30 w-80 rounded-2xl border border-ink/10 bg-white shadow-soft overflow-hidden animate-fade-in"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-ink/5">
            <div className="font-display text-sm">Notifications</div>
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="text-[11px] text-lotus hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-ink/40">
                Nothing new.
              </div>
            ) : (
              items.map((n) => <Row key={n.id} notif={n} />)
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ notif }: { notif: Notif }) {
  const config = {
    conversion: { emoji: "💰", text: `New conversion — ₹${notif.payload.amount}` },
    payout: { emoji: "🎉", text: `Payout sent — net ₹${notif.payload.net}` },
    approval: { emoji: "✅", text: "Your account is approved!" },
    mention: { emoji: "@", text: `Mentioned by ${notif.payload.from}` },
    mute: { emoji: "🔇", text: "You've been muted" },
    ban: { emoji: "🚫", text: "Your account is restricted" },
    announcement: { emoji: "📢", text: "New announcement" },
  } as const;
  const cfg = (config as Record<string, { emoji: string; text: string }>)[notif.type] ?? {
    emoji: "🔔",
    text: notif.type,
  };
  return (
    <div
      className={cn(
        "flex gap-3 px-4 py-3 border-b border-ink/5 last:border-0",
        !notif.read && "bg-cream-100/40",
      )}
    >
      <span className="text-lg">{cfg.emoji}</span>
      <div className="flex-1 min-w-0">
        <div className="text-sm text-ink truncate">{cfg.text}</div>
        <div className="text-[11px] text-ink/45">{formatRelative(notif.createdAt)}</div>
      </div>
      {!notif.read && (
        <span className="mt-1.5 inline-block h-2 w-2 rounded-full bg-lotus" />
      )}
    </div>
  );
}
