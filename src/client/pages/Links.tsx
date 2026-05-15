import { type FormEvent, useEffect, useState } from "react";
import { Copy, Link2, Plus, Share2, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PendingState } from "@/components/ui/PendingState";
import { api } from "@/lib/api";
import { useInfluencerFetch } from "@/hooks/useInfluencerFetch";
import type { ReferralCode } from "@shared/types";
import { formatInr, formatNumber, formatPct } from "@/lib/format";

interface AppConfig {
  appBaseUrl: string;
  commissionInr: number;
  subscriptionInr: number;
  attributionWindowDays: number;
}

export function Links() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const { data: links, pending, error, reload } =
    useInfluencerFetch<ReferralCode[]>("/api/influencer/links");
  const [label, setLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    void api.get<AppConfig>("/api/config").then(setConfig).catch(() => {});
  }, []);

  if (pending) return <PendingState />;

  async function createLink(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    try {
      await api.post<ReferralCode>("/api/influencer/links", { label });
      setLabel("");
      reload();
    } finally {
      setCreating(false);
    }
  }

  async function archive(id: string) {
    if (!confirm("Archive this code? Future clicks will not be tracked.")) return;
    await api.del(`/api/influencer/links/${id}`);
    reload();
  }

  function fullUrl(code: string): string {
    const base = config?.appBaseUrl ?? window.location.origin;
    return `${base.replace(/\/$/, "")}/r/${code}`;
  }

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(url);
    setTimeout(() => setCopied(null), 1500);
  }

  async function share(url: string, label: string | null) {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Inculcate Kids",
          text: `Discover Inculcate Kids — bedtime stories rooted in Indian wisdom${label ? ` (${label})` : ""}.`,
          url,
        });
        return;
      } catch {
        // user cancelled — fall through
      }
    }
    await copy(url);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-ink">Your referral links</h2>
        <p className="text-ink/55 text-sm mt-1">
          Generate one link per channel or campaign. Earn ₹{config?.commissionInr ?? 50} per converted signup —
          attribution window is {config?.attributionWindowDays ?? 30} days.
        </p>
      </div>

      <Card>
        <CardHeader title="Create a new link" subtitle="Add a memorable label — like 'youtube-shorts' or 'launch-week'" />
        <CardBody>
          <form onSubmit={createLink} className="flex flex-col md:flex-row gap-3 md:items-end">
            <Input label="Label" placeholder="e.g. instagram-reel-may"
              value={label} onChange={(e) => setLabel(e.target.value)} className="md:w-80" />
            <Button type="submit" size="md" isLoading={creating} leftIcon={<Plus size={16} />}>
              Generate link
            </Button>
          </form>
        </CardBody>
      </Card>

      {error && (
        <Card className="p-4 text-marigold-dark bg-marigold/10 text-sm">{error}</Card>
      )}

      {links === null ? (
        <Card className="p-8 text-sm text-ink/50">Loading…</Card>
      ) : links.length === 0 ? (
        <EmptyState
          icon={<Link2 size={20} />}
          title="No referral codes yet"
          description="Generate your first link above to start tracking clicks, signups, and conversions."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {links.map((l) => {
            const url = fullUrl(l.code);
            const cr = l.clicks ? (l.conversions / l.clicks) * 100 : 0;
            return (
              <Card key={l.id}>
                <CardBody className="p-5 pt-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-display text-lg">{l.label ?? "Unnamed"}</div>
                      <code className="block mt-1 truncate text-xs text-ink/55 font-mono">{url}</code>
                    </div>
                    <Badge tone={l.is_active ? "success" : "neutral"}>{l.is_active ? "Active" : "Archived"}</Badge>
                  </div>

                  <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                    <Metric label="Clicks" value={formatNumber(l.clicks)} />
                    <Metric label="Signups" value={formatNumber(l.signups)} />
                    <Metric label="Convs" value={formatNumber(l.conversions)} />
                    <Metric label="CR" value={formatPct(cr)} />
                  </div>

                  <div className="mt-3 rounded-xl bg-cream-100/60 p-3 text-sm">
                    <span className="text-ink/55">Earnings: </span>
                    <span className="font-semibold text-ink">{formatInr(l.earnings)}</span>
                  </div>

                  <div className="mt-4 flex gap-2">
                    <Button size="sm" variant="secondary" className="flex-1"
                      onClick={() => copy(url)} leftIcon={<Copy size={14} />}>
                      {copied === url ? "Copied!" : "Copy link"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => share(url, l.label)} leftIcon={<Share2 size={14} />}>
                      Share
                    </Button>
                    {l.is_active && (
                      <Button size="sm" variant="ghost" onClick={() => archive(l.id)} leftIcon={<Trash2 size={14} />}>
                        Archive
                      </Button>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-ink/5 bg-white py-2">
      <div className="font-display text-base text-ink">{value}</div>
      <div className="text-[10px] uppercase tracking-wider text-ink/45">{label}</div>
    </div>
  );
}
