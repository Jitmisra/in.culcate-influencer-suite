import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { PendingState } from "@/components/ui/PendingState";
import { useInfluencerFetch } from "@/hooks/useInfluencerFetch";
import type { PayoutEntry, PayoutStatus } from "@shared/types";
import { formatDateIST, formatInr } from "@/lib/format";

export function Payouts() {
  const { data, pending, error } = useInfluencerFetch<{
    nextCycleEnd: string;
    history: PayoutEntry[];
  }>("/api/influencer/payouts");
  const countdown = useCountdown(data?.nextCycleEnd);

  if (pending) return <PendingState />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-ink">Payouts</h2>
        <p className="text-ink/55 text-sm mt-1">
          Cycles close on the last day of each calendar month at 23:59 IST. Payouts via Razorpay X UPI/IMPS within 5 business days.
        </p>
      </div>

      <Card>
        <div className="h-1 bg-petal-gradient" />
        <CardBody className="p-6">
          <div className="grid md:grid-cols-2 gap-6 items-end">
            <div>
              <div className="text-xs uppercase tracking-wider text-ink/50 font-semibold">
                Next payout cycle ends in
              </div>
              <div className="mt-2 font-display text-4xl text-ink">{countdown}</div>
              {data?.nextCycleEnd && (
                <div className="text-sm text-ink/55 mt-1">
                  {formatDateIST(data.nextCycleEnd)} · 23:59 IST
                </div>
              )}
            </div>
            <div className="rounded-2xl bg-cream-100/60 p-4 text-sm text-ink/70">
              ℹ️ Payouts are released when your available balance ≥ ₹100. TDS @5% u/s 194H is auto-deducted once
              your FY earnings cross ₹15,000.
            </div>
          </div>
        </CardBody>
      </Card>

      {error && (
        <Card className="p-4 text-marigold-dark bg-marigold/10 text-sm">{error}</Card>
      )}

      <Card>
        <CardHeader title="Payout history" subtitle="Statements downloadable as PDF" />
        <CardBody>
          {!data ? (
            <p className="text-sm text-ink/50 py-4">Loading…</p>
          ) : data.history.length === 0 ? (
            <p className="text-sm text-ink/50 py-4">No payouts yet — once your balance clears the threshold you'll see it here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Cycle</th>
                    <th className="py-2 font-medium text-right">Gross</th>
                    <th className="py-2 font-medium text-right">TDS</th>
                    <th className="py-2 font-medium text-right">Net</th>
                    <th className="py-2 font-medium">Rail</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium">Statement</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map((p) => (
                    <tr key={p.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-3">{formatDateIST(p.cycleStart)} – {formatDateIST(p.cycleEnd)}</td>
                      <td className="py-3 text-right">{formatInr(p.gross)}</td>
                      <td className="py-3 text-right text-ink/55">{formatInr(p.tds)}</td>
                      <td className="py-3 text-right font-semibold">{formatInr(p.net)}</td>
                      <td className="py-3 text-ink/55">{p.rail}</td>
                      <td className="py-3"><PayoutStatusBadge status={p.status} /></td>
                      <td className="py-3">
                        {p.statement_url ? (
                          <a href={p.statement_url} className="inline-flex items-center gap-1 text-lotus hover:underline text-xs">
                            <Download size={12} /> PDF
                          </a>
                        ) : <span className="text-ink/40 text-xs">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function PayoutStatusBadge({ status }: { status: PayoutStatus }) {
  const map = {
    pending: { tone: "warning" as const, label: "Pending" },
    processing: { tone: "info" as const, label: "Processing" },
    paid: { tone: "success" as const, label: "Paid" },
    failed: { tone: "danger" as const, label: "Failed" },
  };
  const cfg = map[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

function useCountdown(targetIso: string | undefined): string {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  if (!targetIso) return "—";
  const diff = Math.max(0, Date.parse(targetIso) - now);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  if (days >= 1) return `${days}d ${hours}h`;
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  return `${hours}h ${minutes}m`;
}
