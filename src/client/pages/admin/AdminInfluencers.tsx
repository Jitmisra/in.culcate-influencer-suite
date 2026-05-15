import { useEffect, useState } from "react";
import { Check, Ban, X, VolumeX } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

interface Row {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  status: string;
  full_name: string | null;
  upi_id: string | null;
  mobile: string | null;
  created_at: string;
  kyc_submitted_at: string | null;
  approved_at: string | null;
  total_signups: number;
  total_conversions: number;
  total_earnings: number;
}

const TABS = ["pending", "approved", "muted", "banned", "rejected"] as const;

export function AdminInfluencers() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await api.get<Row[]>(`/api/admin/influencers?status=${tab}`);
      setRows(data);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function approve(id: string) {
    await api.post(`/api/admin/influencers/${id}/approve`);
    void load();
  }
  async function reject(id: string) {
    if (!confirm("Reject this application?")) return;
    await api.post(`/api/admin/influencers/${id}/reject`);
    void load();
  }
  async function ban(id: string) {
    const reason = prompt("Reason for ban?") ?? undefined;
    await api.post(`/api/admin/influencers/${id}/ban`, { reason });
    void load();
  }
  async function mute(id: string) {
    const hours = Number(prompt("Mute for how many hours?", "24"));
    if (!hours) return;
    await api.post(`/api/admin/influencers/${id}/mute`, { hours });
    void load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Influencers</h2>
        <p className="text-ink/55 text-sm mt-1">
          Approve applications, manage status, and audit lifetime activity.
        </p>
      </div>

      <div className="flex gap-1 border-b border-ink/10">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              "px-4 py-2 text-sm font-semibold capitalize border-b-2 -mb-px transition-colors",
              tab === t
                ? "border-lotus text-ink"
                : "border-transparent text-ink/55 hover:text-ink",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader title={`${tab[0].toUpperCase()}${tab.slice(1)} (${rows.length})`} />
        <CardBody>
          {loading ? (
            <p className="text-sm text-ink/50">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-ink/50">Nothing here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink/50 border-b border-ink/5">
                    <th className="py-2 font-medium">Creator</th>
                    <th className="py-2 font-medium">Email</th>
                    <th className="py-2 font-medium">UPI</th>
                    <th className="py-2 font-medium text-right">Signups</th>
                    <th className="py-2 font-medium text-right">Convs</th>
                    <th className="py-2 font-medium text-right">Earnings</th>
                    <th className="py-2 font-medium">Status</th>
                    <th className="py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-3">
                        <div className="font-semibold text-ink">
                          {r.full_name ?? r.display_name ?? "—"}
                        </div>
                        <div className="text-[11px] text-ink/45">
                          Applied {new Date(r.kyc_submitted_at ?? r.created_at).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 text-ink/70">{r.email}</td>
                      <td className="py-3 text-ink/70 font-mono text-xs">{r.upi_id ?? "—"}</td>
                      <td className="py-3 text-right">{r.total_signups}</td>
                      <td className="py-3 text-right">{r.total_conversions}</td>
                      <td className="py-3 text-right font-semibold">₹{r.total_earnings.toFixed(2)}</td>
                      <td className="py-3">
                        <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex gap-1">
                          {r.status === "pending" && (
                            <>
                              <Button size="sm" leftIcon={<Check size={12} />} onClick={() => approve(r.id)}>
                                Approve
                              </Button>
                              <Button size="sm" variant="ghost" leftIcon={<X size={12} />} onClick={() => reject(r.id)}>
                                Reject
                              </Button>
                            </>
                          )}
                          {r.status === "approved" && (
                            <>
                              <Button size="sm" variant="ghost" leftIcon={<VolumeX size={12} />} onClick={() => mute(r.id)}>
                                Mute
                              </Button>
                              <Button size="sm" variant="danger" leftIcon={<Ban size={12} />} onClick={() => ban(r.id)}>
                                Ban
                              </Button>
                            </>
                          )}
                        </div>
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

function statusTone(s: string) {
  if (s === "approved") return "success" as const;
  if (s === "pending") return "warning" as const;
  if (s === "muted") return "info" as const;
  return "danger" as const;
}
