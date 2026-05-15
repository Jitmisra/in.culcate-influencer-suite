import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { PendingState } from "@/components/ui/PendingState";
import { useInfluencerFetch } from "@/hooks/useInfluencerFetch";
import type { CommissionStatus, EarningEntry } from "@shared/types";
import { formatDateTimeIST, formatInr } from "@/lib/format";

export function Earnings() {
  const { data, loading, pending, error } =
    useInfluencerFetch<EarningEntry[]>("/api/influencer/earnings");

  if (pending) return <PendingState />;

  const totals = (data ?? []).reduce(
    (acc, e) => {
      if (e.status === "pending") acc.pending += e.amount;
      else if (e.status === "available") acc.available += e.amount;
      else if (e.status === "paid_out") acc.paid += e.amount;
      else if (e.status === "reversed") acc.reversed += e.amount;
      return acc;
    },
    { pending: 0, available: 0, paid: 0, reversed: 0 },
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-ink">Earnings ledger</h2>
        <p className="text-ink/55 text-sm mt-1">
          Each row is one converted signup. Pending → Available (clears clawback window) → Paid out.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Pending (in clawback)" value={formatInr(totals.pending)} tone="warning" />
        <SummaryCard label="Available to pay" value={formatInr(totals.available)} tone="info" />
        <SummaryCard label="Paid out" value={formatInr(totals.paid)} tone="success" />
        <SummaryCard label="Reversed" value={formatInr(totals.reversed)} tone="danger" />
      </div>

      {error && (
        <Card className="p-4 text-marigold-dark bg-marigold/10 text-sm">{error}</Card>
      )}

      <Card>
        <CardHeader title="All commissions" subtitle="Newest first · last 200" />
        <CardBody>
          {loading ? (
            <p className="text-sm text-ink/50 py-4">Loading…</p>
          ) : !data || data.length === 0 ? (
            <p className="text-sm text-ink/50 py-4">No earnings yet. Share your link to get started.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Date</th>
                    <th className="py-2 font-medium">Referred user</th>
                    <th className="py-2 font-medium text-right">Amount</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium">Payout</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((e) => (
                    <tr key={e.id} className="border-b border-ink/5 last:border-0 hover:bg-cream-100/30">
                      <td className="py-3 text-ink/70">{formatDateTimeIST(e.date)}</td>
                      <td className="py-3 font-mono text-ink/70">{e.referredUserMasked}</td>
                      <td className="py-3 text-right font-semibold">{formatInr(e.amount)}</td>
                      <td className="py-3"><StatusBadge status={e.status} /></td>
                      <td className="py-3 text-ink/60 font-mono text-xs">{e.payoutId ?? "—"}</td>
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

function SummaryCard({ label, value, tone }: {
  label: string; value: string; tone: "warning" | "info" | "success" | "danger";
}) {
  const colors = {
    warning: "from-sun to-sun-light", info: "from-sky to-sky-light",
    success: "from-leaf to-leaf-light", danger: "from-marigold to-marigold-light",
  };
  return (
    <Card>
      <div className={`h-1 bg-gradient-to-r ${colors[tone]}`} />
      <CardBody className="pt-4">
        <div className="text-[11px] uppercase tracking-wider text-ink/50 font-semibold">{label}</div>
        <div className="font-display text-2xl text-ink mt-1">{value}</div>
      </CardBody>
    </Card>
  );
}

function StatusBadge({ status }: { status: CommissionStatus }) {
  const map = {
    pending: { tone: "warning" as const, label: "Pending" },
    available: { tone: "info" as const, label: "Available" },
    paid_out: { tone: "success" as const, label: "Paid out" },
    reversed: { tone: "danger" as const, label: "Reversed" },
  };
  const cfg = map[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
