import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Trash2, IndianRupee, Plus, RefreshCcw } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

type Rate = {
  id: string;
  influencer_id: string | null;
  product_type: "story" | "subscription";
  amount_inr: number;
  updated_at: string;
  full_name: string | null;
  email: string | null;
};

type Influencer = {
  id: string;
  full_name: string | null;
  display_name: string | null;
  email: string;
};

export function AdminCommissions() {
  const [rates, setRates] = useState<Rate[]>([]);
  const [influencers, setInfluencers] = useState<Influencer[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setBusy(true);
    try {
      const [r, i] = await Promise.all([
        api.get<Rate[]>("/api/admin/commission-rates"),
        api.get<Influencer[]>("/api/admin/influencers?status=approved"),
      ]);
      setRates(r);
      setInfluencers(i);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Failed to load.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);

  const defaults = useMemo(() => ({
    story: rates.find((r) => r.influencer_id === null && r.product_type === "story"),
    subscription: rates.find((r) => r.influencer_id === null && r.product_type === "subscription"),
  }), [rates]);

  const overrides = rates.filter((r) => r.influencer_id !== null);

  async function saveRate(payload: { influencerId: string | null; productType: "story" | "subscription"; amountInr: number }) {
    setMsg(null);
    try {
      await api.post("/api/admin/commission-rates", payload);
      await load();
      setMsg("Saved.");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Save failed.");
    }
  }

  async function deleteOverride(id: string) {
    if (!confirm("Remove this override? The influencer reverts to the default rate.")) return;
    try {
      await api.del(`/api/admin/commission-rates/${id}`);
      await load();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Delete failed.");
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold">Commissions</h1>
          <p className="text-sm text-cream/60">
            Set the default INR commission per product. Override per influencer for high-volume creators.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => void load()} disabled={busy}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </header>

      {msg && (
        <div className="rounded-xl border border-cream/15 bg-cream/5 px-4 py-2 text-xs text-cream/80">{msg}</div>
      )}

      {/* Defaults */}
      <Card>
        <CardHeader title="Global defaults" subtitle="Applies to every approved influencer unless overridden below." />
        <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <DefaultRateForm
            label="Single story (₹ per conversion)"
            currentInr={defaults.story?.amount_inr ?? 0}
            onSave={(amount) => saveRate({ influencerId: null, productType: "story", amountInr: amount })}
          />
          <DefaultRateForm
            label="Weekly subscription (₹ per conversion)"
            currentInr={defaults.subscription?.amount_inr ?? 0}
            onSave={(amount) => saveRate({ influencerId: null, productType: "subscription", amountInr: amount })}
          />
        </CardBody>
      </Card>

      {/* Per-influencer overrides */}
      <Card>
        <CardHeader
          title="Per-influencer overrides"
          subtitle="Pay specific creators a different rate. Most specific match wins (creator + product) > creator > default."
        />
        <CardBody className="space-y-3">
          <AddOverrideForm influencers={influencers} onSubmit={saveRate} />

          {overrides.length === 0 ? (
            <div className="text-xs text-cream/50 italic">No overrides yet.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-[11px] uppercase tracking-wider text-cream/40">
                <tr>
                  <th className="text-left py-2">Influencer</th>
                  <th className="text-left py-2">Product</th>
                  <th className="text-right py-2">₹ per conversion</th>
                  <th className="text-right py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream/10">
                {overrides.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3">
                      <div className="font-semibold">{o.full_name ?? o.email ?? "—"}</div>
                      <div className="text-[11px] text-cream/45">{o.email}</div>
                    </td>
                    <td className="py-3 capitalize">{o.product_type}</td>
                    <td className="py-3 text-right font-mono">₹{o.amount_inr}</td>
                    <td className="py-3 text-right">
                      <button
                        className="text-xs text-rose-300 hover:text-rose-200"
                        onClick={() => deleteOverride(o.id)}
                      >
                        <Trash2 className="inline h-3.5 w-3.5" /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function DefaultRateForm({
  label,
  currentInr,
  onSave,
}: {
  label: string;
  currentInr: number;
  onSave: (amount: number) => void;
}) {
  const [value, setValue] = useState(String(currentInr));
  useEffect(() => setValue(String(currentInr)), [currentInr]);

  return (
    <form
      className="rounded-xl border border-cream/15 bg-cream/5 p-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value);
        if (Number.isFinite(n) && n >= 0) onSave(Math.floor(n));
      }}
    >
      <label className="block text-xs uppercase tracking-wider text-cream/50">{label}</label>
      <div className="relative">
        <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cream/40" />
        <Input
          type="number"
          min="0"
          step="1"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="pl-9"
        />
      </div>
      <Button type="submit" size="sm">Save</Button>
    </form>
  );
}

function AddOverrideForm({
  influencers,
  onSubmit,
}: {
  influencers: Influencer[];
  onSubmit: (p: { influencerId: string; productType: "story" | "subscription"; amountInr: number }) => void;
}) {
  const [infId, setInfId] = useState("");
  const [product, setProduct] = useState<"story" | "subscription">("story");
  const [amount, setAmount] = useState("");

  function handle(e: FormEvent) {
    e.preventDefault();
    const n = Number(amount);
    if (!infId || !Number.isFinite(n) || n < 0) return;
    onSubmit({ influencerId: infId, productType: product, amountInr: Math.floor(n) });
    setAmount("");
  }

  return (
    <form onSubmit={handle} className="grid grid-cols-1 md:grid-cols-[1fr_140px_140px_auto] gap-2 items-end">
      <div>
        <label className="block text-[11px] uppercase tracking-wider text-cream/50 mb-1">Influencer</label>
        <select
          value={infId}
          onChange={(e) => setInfId(e.target.value)}
          className="w-full rounded-lg border border-cream/15 bg-cream/5 px-3 py-2 text-sm text-cream"
          required
        >
          <option value="">Pick approved influencer…</option>
          {influencers.map((i) => (
            <option key={i.id} value={i.id}>
              {i.full_name ?? i.display_name ?? i.email} — {i.email}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-[11px] uppercase tracking-wider text-cream/50 mb-1">Product</label>
        <select
          value={product}
          onChange={(e) => setProduct(e.target.value as "story" | "subscription")}
          className="w-full rounded-lg border border-cream/15 bg-cream/5 px-3 py-2 text-sm text-cream"
        >
          <option value="story">Story</option>
          <option value="subscription">Subscription</option>
        </select>
      </div>
      <div>
        <label className="block text-[11px] uppercase tracking-wider text-cream/50 mb-1">₹ amount</label>
        <Input
          type="number"
          min="0"
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      <Button type="submit" size="sm">
        <Plus className="mr-1 h-3.5 w-3.5" />
        Override
      </Button>
    </form>
  );
}
