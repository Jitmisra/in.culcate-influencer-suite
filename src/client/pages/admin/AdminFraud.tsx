import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { api } from "@/lib/api";
import { formatDateTimeIST } from "@/lib/format";

interface Flag {
  id: string;
  influencer_id: string | null;
  flag_type: string;
  evidence: string;
  status: string;
  created_at: string;
}

export function AdminFraud() {
  const [items, setItems] = useState<Flag[] | null>(null);

  useEffect(() => {
    void api.get<Flag[]>("/api/admin/fraud-flags").then(setItems);
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Fraud flags</h2>
        <p className="text-ink/55 text-sm mt-1">
          Conversions auto-flagged for review when more than 3 share an IP or device fingerprint within 24 hours, or when self-referral is detected.
        </p>
      </div>

      {items === null ? (
        <p className="text-sm text-ink/50">Loading…</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ShieldAlert size={20} />}
          title="No open flags"
          description="When the system spots a suspicious cluster, the conversion is quarantined and shown here for human review."
        />
      ) : (
        <Card>
          <CardHeader title={`Open flags (${items.length})`} />
          <CardBody>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Created</th>
                    <th className="py-2 font-medium">Influencer</th>
                    <th className="py-2 font-medium">Type</th>
                    <th className="py-2 font-medium">Evidence</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((f) => (
                    <tr key={f.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-3 text-ink/70">{formatDateTimeIST(f.created_at)}</td>
                      <td className="py-3 font-mono text-xs">{f.influencer_id ?? "—"}</td>
                      <td className="py-3"><Badge tone="warning">{f.flag_type}</Badge></td>
                      <td className="py-3 text-ink/60 text-xs font-mono break-all max-w-md">
                        {f.evidence}
                      </td>
                      <td className="py-3"><Badge tone="danger">{f.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
