import { useState } from "react";
import { Link } from "react-router-dom";
import {
  TrendingUp,
  MousePointerClick,
  UserPlus,
  CreditCard,
  Clock3,
  Trophy,
  ArrowUpRight,
  Calendar,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PendingState } from "@/components/ui/PendingState";
import { useInfluencerFetch } from "@/hooks/useInfluencerFetch";
import {
  formatDateTimeIST,
  formatInr,
  formatNumber,
  formatPct,
  formatRelative,
} from "@/lib/format";
import type { DashboardResponse } from "@shared/types";
import { cn } from "@/lib/cn";

const RANGES = [
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "90d", label: "90d" },
  { value: "all", label: "All time" },
] as const;
type Range = (typeof RANGES)[number]["value"];

export function Dashboard() {
  const [range, setRange] = useState<Range>("30d");
  const { data, loading, pending, error } = useInfluencerFetch<DashboardResponse>(
    `/api/influencer/dashboard?range=${range}`,
    [range],
  );

  if (pending) return <PendingState />;

  if (error) {
    return (
      <Card className="p-6 text-marigold-dark bg-marigold/10">
        Couldn't load dashboard: {error}
      </Card>
    );
  }

  const isEmpty = !loading && data && data.kpis.totalClicks === 0 && data.links.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl text-ink">Your performance</h2>
          <p className="text-ink/55 text-sm">
            All times in IST · Conversion = first ₹90 paid.
          </p>
        </div>
        <RangePicker value={range} onChange={setRange} />
      </div>

      <div className="grid gap-4 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={<MousePointerClick size={16} />} label="Clicks" value={formatNumber(data?.kpis.totalClicks ?? 0)} loading={loading} tone="sky" />
        <Kpi icon={<UserPlus size={16} />} label="Signups" value={formatNumber(data?.kpis.signups ?? 0)} loading={loading} tone="lotus" />
        <Kpi icon={<CreditCard size={16} />} label="Paid conversions" value={formatNumber(data?.kpis.paidConversions ?? 0)} loading={loading} tone="marigold" />
        <Kpi icon={<Clock3 size={16} />} label="Pending earnings" value={formatInr(data?.kpis.pendingEarnings ?? 0)} loading={loading} tone="sun" />
        <Kpi icon={<Trophy size={16} />} label="Lifetime" value={formatInr(data?.kpis.lifetimeEarnings ?? 0)} loading={loading} tone="leaf" />
        <Kpi icon={<TrendingUp size={16} />} label="Projected month-end" value={formatInr(data?.kpis.projectedMonthEnd ?? 0)} loading={loading} tone="ink" />
      </div>

      {isEmpty && (
        <EmptyState
          icon={<ArrowUpRight size={22} />}
          title="Generate your first link"
          description="Create a unique referral code, share it on your channels, and watch this dashboard light up."
          action={
            <Link to="/links">
              <Button>Create referral link</Button>
            </Link>
          }
        />
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Daily growth" subtitle="Last 30 days" action={<Badge tone="info">conversions</Badge>} />
          <CardBody>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.series ?? []}>
                  <defs>
                    <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#BB5CFF" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#BB5CFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#23204515" />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} stroke="#23204555" style={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} stroke="#23204555" style={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="conversions" stroke="#BB5CFF" strokeWidth={2} fill="url(#grad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Funnel" subtitle="From click to paid" />
          <CardBody>
            <Funnel steps={data?.funnel ?? [
              { label: "Clicks", value: 0, dropOffPct: 0 },
              { label: "Signups", value: 0, dropOffPct: 0 },
              { label: "Paid conversions", value: 0, dropOffPct: 0 },
            ]} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Per-link performance"
          subtitle="All time totals per code"
          action={
            <Link to="/links">
              <Button size="sm" variant="ghost">Manage links <ArrowUpRight size={14} /></Button>
            </Link>
          }
        />
        <CardBody>
          {!data?.links?.length ? (
            <p className="text-sm text-ink/50 py-4">No referral codes yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Code</th>
                    <th className="py-2 font-medium">Label</th>
                    <th className="py-2 font-medium text-right">Clicks</th>
                    <th className="py-2 font-medium text-right">Signups</th>
                    <th className="py-2 font-medium text-right">Conv.</th>
                    <th className="py-2 font-medium text-right">CR</th>
                    <th className="py-2 font-medium text-right">Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {data.links.map((l) => {
                    const cr = l.clicks ? (l.conversions / l.clicks) * 100 : 0;
                    return (
                      <tr key={l.id} className="border-b border-ink/5 last:border-0 hover:bg-cream-100/30">
                        <td className="py-3 font-mono font-semibold">{l.code}</td>
                        <td className="py-3 text-ink/70">{l.label ?? "—"}</td>
                        <td className="py-3 text-right">{formatNumber(l.clicks)}</td>
                        <td className="py-3 text-right">{formatNumber(l.signups)}</td>
                        <td className="py-3 text-right">{formatNumber(l.conversions)}</td>
                        <td className="py-3 text-right">{formatPct(cr)}</td>
                        <td className="py-3 text-right font-semibold">{formatInr(l.earnings)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Recent activity" subtitle="Last 50 events" action={<Calendar size={16} className="text-ink/40" />} />
        <CardBody>
          {!data?.recentActivity?.length ? (
            <p className="text-sm text-ink/50 py-4">Nothing here yet.</p>
          ) : (
            <ul className="divide-y divide-ink/5">
              {data.recentActivity.map((a, i) => (
                <li key={i} className="flex items-center justify-between py-3 text-sm">
                  <div className="flex items-center gap-3">
                    <ActivityIcon type={a.type} />
                    <div>
                      <div className="text-ink">
                        {a.type === "click" && (
                          <>New click on <span className="font-mono">{a.code}</span>
                            {a.utm_source && <span className="ml-1 text-ink/50">via {a.utm_source}</span>}
                          </>
                        )}
                        {a.type === "signup" && (
                          <>Signup <span className="text-ink/50 font-mono">{a.userMasked}</span> via <span className="font-mono">{a.code}</span></>
                        )}
                        {a.type === "conversion" && (
                          <><span className="text-marigold-dark font-semibold">₹{a.amount}</span> converted by <span className="font-mono">{a.userMasked}</span></>
                        )}
                      </div>
                      <div className="text-xs text-ink/45">{formatRelative(a.ts)} · {formatDateTimeIST(a.ts)}</div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function RangePicker({ value, onChange }: { value: Range; onChange: (v: Range) => void }) {
  return (
    <div className="inline-flex rounded-xl bg-white shadow-card p-1 border border-ink/5">
      {RANGES.map((r) => (
        <button key={r.value} onClick={() => onChange(r.value)}
          className={cn(
            "h-8 px-3 text-xs font-semibold rounded-lg transition-colors",
            value === r.value ? "bg-ink text-cream" : "text-ink/60 hover:text-ink",
          )}>
          {r.label}
        </button>
      ))}
    </div>
  );
}

function Kpi({ icon, label, value, loading, tone }: {
  icon: React.ReactNode; label: string; value: string; loading: boolean;
  tone: "sky" | "lotus" | "marigold" | "sun" | "leaf" | "ink";
}) {
  const accent = {
    sky: "from-sky to-sky-light", lotus: "from-lotus to-lotus-light",
    marigold: "from-marigold to-marigold-light", sun: "from-sun to-sun-light",
    leaf: "from-leaf to-leaf-light", ink: "from-ink to-ink-400",
  }[tone];
  return (
    <Card className="overflow-hidden">
      <div className={cn("h-1 bg-gradient-to-r", accent)} />
      <CardBody className="pt-4">
        <div className="flex items-center justify-between text-ink/55 text-[11px] uppercase tracking-wider font-semibold">
          <span>{label}</span>{icon}
        </div>
        {loading
          ? <div className="mt-2 h-7 w-3/4 rounded-md bg-ink/5 animate-pulse" />
          : <div className="mt-1 font-display text-2xl text-ink">{value}</div>}
      </CardBody>
    </Card>
  );
}

function Funnel({ steps }: { steps: { label: string; value: number; dropOffPct: number }[] }) {
  const max = Math.max(...steps.map((s) => s.value), 1);
  const colors = ["#26AEF5", "#BB5CFF", "#FB7539"];
  return (
    <div className="space-y-3">
      {steps.map((s, i) => {
        const pct = (s.value / max) * 100;
        return (
          <div key={s.label}>
            <div className="flex items-baseline justify-between text-sm mb-1">
              <span className="text-ink/70">{s.label}</span>
              <span className="font-semibold text-ink">{formatNumber(s.value)}</span>
            </div>
            <div className="h-3 rounded-full bg-ink/5 overflow-hidden">
              <div style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: colors[i] ?? "#232045" }}
                className="h-full rounded-full transition-all duration-500" />
            </div>
            {i > 0 && (
              <div className="text-xs text-ink/45 mt-1">
                {formatPct(s.dropOffPct)} drop-off from previous step
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ActivityIcon({ type }: { type: "click" | "signup" | "conversion" }) {
  const map = {
    click: { Icon: MousePointerClick, color: "bg-sky/15 text-sky-dark" },
    signup: { Icon: UserPlus, color: "bg-lotus/15 text-lotus-dark" },
    conversion: { Icon: CreditCard, color: "bg-marigold/15 text-marigold-dark" },
  } as const;
  const { Icon, color } = map[type];
  return (
    <span className={cn("grid h-8 w-8 place-items-center rounded-xl", color)}>
      <Icon size={14} />
    </span>
  );
}
