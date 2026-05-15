import { useEffect, useState } from "react";
import { Wallet, RefreshCw, Play } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api";
import { formatInr } from "@/lib/format";

interface PendingPayout {
  influencer_id: string;
  email: string;
  display_name: string | null;
  upi_id: string | null;
  available: number;
}

export function AdminPayouts() {
  const [rows, setRows] = useState<PendingPayout[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    const r = await api.get<PendingPayout[]>("/api/admin/payouts/pending");
    setRows(r);
  }
  useEffect(() => {
    void load();
  }, []);

  async function sweep() {
    setBusy(true);
    try {
      await api.post("/api/admin/payouts/sweep-cycle");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function process(influencerId: string) {
    const ref = prompt("Razorpay X reference (optional)") ?? undefined;
    setBusy(true);
    try {
      await api.post("/api/admin/payouts/process", {
        influencerId,
        rail: "razorpay_x",
        railReference: ref,
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h2 className="font-display text-3xl">Payouts</h2>
          <p className="text-ink/55 text-sm mt-1">
            Clear the clawback window, then process eligible balances.
          </p>
        </div>
        <Button onClick={sweep} variant="secondary" isLoading={busy} leftIcon={<RefreshCw size={14} />}>
          Sweep cycle (pending → available)
        </Button>
      </div>

      <Card>
        <CardHeader title="Eligible for payout" subtitle="Balance ≥ ₹100" />
        <CardBody>
          {!rows ? (
            <p className="text-sm text-ink/50">Loading…</p>
          ) : rows.length === 0 ? (
            <div className="text-center py-8 text-ink/50 text-sm">
              <Wallet className="mx-auto mb-2" />
              No payouts queued.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Creator</th>
                    <th className="py-2 font-medium">UPI</th>
                    <th className="py-2 font-medium text-right">Available</th>
                    <th className="py-2 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.influencer_id} className="border-b border-ink/5 last:border-0">
                      <td className="py-3">
                        <div className="font-semibold">{r.display_name ?? "—"}</div>
                        <div className="text-[11px] text-ink/45">{r.email}</div>
                      </td>
                      <td className="py-3 font-mono text-xs">{r.upi_id ?? "—"}</td>
                      <td className="py-3 text-right font-semibold">{formatInr(r.available)}</td>
                      <td className="py-3 text-right">
                        <Button size="sm" leftIcon={<Play size={12} />} onClick={() => process(r.influencer_id)}>
                          Process
                        </Button>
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
