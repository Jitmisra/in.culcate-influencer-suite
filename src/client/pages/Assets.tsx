import { useMemo, useState } from "react";
import { Copy, Download, FileImage } from "lucide-react";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PendingState } from "@/components/ui/PendingState";
import { useInfluencerFetch } from "@/hooks/useInfluencerFetch";
import type { AssetItem } from "@shared/types";
import { cn } from "@/lib/cn";

const PLATFORMS = ["all", "instagram", "youtube", "x", "whatsapp"] as const;
type Platform = (typeof PLATFORMS)[number];

export function Assets() {
  const { data: items, pending, error } = useInfluencerFetch<AssetItem[]>(
    "/api/influencer/assets",
  );
  const [platform, setPlatform] = useState<Platform>("all");

  if (pending) return <PendingState />;

  const filtered = useMemo(() => {
    if (!items) return [];
    if (platform === "all") return items;
    return items.filter((a) => a.platform_tags.includes(platform));
  }, [items, platform]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-ink">Asset library</h2>
        <p className="text-ink/55 text-sm mt-1">
          Pre-approved logos, banners, screenshots, and sample captions to use on your channels.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {PLATFORMS.map((p) => (
          <button key={p} onClick={() => setPlatform(p)}
            className={cn(
              "rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              platform === p ? "bg-ink text-cream" : "bg-white text-ink/60 border border-ink/10 hover:text-ink",
            )}>
            {p === "all" ? "All platforms" : p[0].toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>

      {error && (
        <Card className="p-4 text-marigold-dark bg-marigold/10 text-sm">{error}</Card>
      )}

      {items === null ? (
        <p className="text-sm text-ink/50">Loading…</p>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<FileImage size={20} />}
          title="No assets yet"
          description="Inculcate will publish brand-approved assets here soon."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((a) => (<AssetCard key={a.id} item={a} />))}
        </div>
      )}
    </div>
  );
}

function AssetCard({ item }: { item: AssetItem }) {
  return (
    <Card>
      <div className="aspect-video bg-cream-100/60 grid place-items-center text-ink/30 overflow-hidden rounded-t-2xl">
        {item.preview_url ? (
          <img src={item.preview_url} alt={item.title} className="w-full h-full object-cover" />
        ) : (
          <FileImage size={32} />
        )}
      </div>
      <CardBody className="p-4 pt-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-display text-base text-ink">{item.title}</div>
            <div className="text-xs text-ink/55 mt-0.5">{item.asset_type}</div>
          </div>
          <div className="flex gap-1">
            {item.platform_tags.map((tag) => (<Badge key={tag} tone="neutral">{tag}</Badge>))}
          </div>
        </div>
        {item.caption && (
          <div className="mt-3 rounded-xl bg-cream-100/60 p-3 text-xs text-ink/70 line-clamp-3">{item.caption}</div>
        )}
        <div className="mt-3 flex gap-2">
          <a href={item.download_url} className="flex-1">
            <Button size="sm" variant="secondary" className="w-full" leftIcon={<Download size={14} />}>Download</Button>
          </a>
          {item.caption && (
            <Button size="sm" variant="ghost" leftIcon={<Copy size={14} />}
              onClick={() => navigator.clipboard.writeText(item.caption!)}>
              Caption
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
