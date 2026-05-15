import { useEffect, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { formatDateTimeIST, formatInr } from "@/lib/format";

interface LedgerRow {
  kind: string;
  id: string;
  created_at: string;
  amount: number;
  status: string;
  influencer_id: string;
  referral_id: string;
  payout_id: string | null;
}

export function AdminLedger() {
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  useEffect(() => {
    void api.get<LedgerRow[]>("/api/admin/ledger").then(setRows);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Ledger</h2>
        <p className="text-ink/55 text-sm mt-1">
          Full commission event log — newest first, latest 200 rows.
        </p>
      </div>

      <Card>
        <CardHeader title="Commission events" />
        <CardBody>
          {!rows ? (
            <p className="text-sm text-ink/50">Loading…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Time</th>
                    <th className="py-2 font-medium">Influencer</th>
                    <th className="py-2 font-medium">Referral</th>
                    <th className="py-2 font-medium">Payout</th>
                    <th className="py-2 font-medium text-right">Amount</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-3 text-ink/70 whitespace-nowrap">
                        {formatDateTimeIST(r.created_at)}
                      </td>
                      <td className="py-3 font-mono text-xs">{r.influencer_id}</td>
                      <td className="py-3 font-mono text-xs">{r.referral_id}</td>
                      <td className="py-3 font-mono text-xs">{r.payout_id ?? "—"}</td>
                      <td className="py-3 text-right font-semibold">{formatInr(r.amount)}</td>
                      <td className="py-3">
                        <Badge
                          tone={
                            r.status === "paid_out"
                              ? "success"
                              : r.status === "reversed"
                              ? "danger"
                              : r.status === "available"
                              ? "info"
                              : "warning"
                          }
                        >
                          {r.status}
                        </Badge>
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
