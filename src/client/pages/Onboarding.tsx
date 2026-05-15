import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/api";

export function Onboarding() {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    pan: "",
    mobile: "",
    upiId: "",
    bankAccount: "",
    bankIfsc: "",
    address: "",
    instagram: "",
    youtube: "",
    x: "",
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api.post("/api/auth/kyc", {
        fullName: form.fullName,
        pan: form.pan.toUpperCase() || undefined,
        mobile: form.mobile,
        upiId: form.upiId || undefined,
        bankAccount: form.bankAccount || undefined,
        bankIfsc: form.bankIfsc || undefined,
        address: form.address || undefined,
        socialHandles: {
          instagram: form.instagram || undefined,
          youtube: form.youtube || undefined,
          x: form.x || undefined,
        },
      });
      setSaved(true);
      setTimeout(() => nav("/"), 800);
    } catch (e) {
      if (e instanceof ApiError) {
        setErr(`${e.code === "invalid_input" ? "Check this field — " : ""}${e.message}`);
      } else {
        setErr(e instanceof Error ? e.message : "Could not save");
      }
    } finally {
      setBusy(false);
    }
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-3xl text-ink">Tell us about you</h2>
      <p className="text-ink/55 mt-1">
        We use these details to verify your identity and pay you out. Your PAN and bank details are stored encrypted.
      </p>

      <Card className="mt-6">
        <CardHeader title="Basic info" subtitle="Required to approve your account" />
        <CardBody>
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            <Input
              label="Full name (as on PAN)"
              required
              value={form.fullName}
              onChange={(e) => set("fullName", e.target.value)}
            />
            <Input
              label="Mobile (with country code)"
              required
              value={form.mobile}
              onChange={(e) => set("mobile", e.target.value)}
              placeholder="+91 98XXXXXXXX"
            />
            <Input
              label="PAN"
              value={form.pan}
              onChange={(e) => set("pan", e.target.value)}
              placeholder="ABCDE1234F"
              maxLength={10}
            />
            <Input
              label="UPI ID"
              hint="Preferred payout rail"
              value={form.upiId}
              onChange={(e) => set("upiId", e.target.value)}
              placeholder="name@bank"
            />
            <Input
              label="Bank account (alt)"
              value={form.bankAccount}
              onChange={(e) => set("bankAccount", e.target.value)}
            />
            <Input
              label="IFSC"
              value={form.bankIfsc}
              onChange={(e) => set("bankIfsc", e.target.value)}
            />
            <div className="md:col-span-2">
              <Input
                label="Address"
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
              />
            </div>

            <div className="md:col-span-2 pt-2">
              <div className="font-display text-base text-ink mb-3">Social handles</div>
              <div className="grid gap-4 md:grid-cols-3">
                <Input
                  label="Instagram"
                  placeholder="@handle"
                  value={form.instagram}
                  onChange={(e) => set("instagram", e.target.value)}
                />
                <Input
                  label="YouTube"
                  placeholder="@channel"
                  value={form.youtube}
                  onChange={(e) => set("youtube", e.target.value)}
                />
                <Input
                  label="X (Twitter)"
                  placeholder="@handle"
                  value={form.x}
                  onChange={(e) => set("x", e.target.value)}
                />
              </div>
            </div>

            {err && (
              <div className="md:col-span-2 rounded-xl bg-marigold/10 px-3 py-2 text-sm text-marigold-dark">
                {err}
              </div>
            )}
            {saved && (
              <div className="md:col-span-2 rounded-xl bg-leaf/15 px-3 py-2 text-sm text-leaf-dark">
                Saved! Your application is now in the review queue.
              </div>
            )}
            <div className="md:col-span-2 flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => nav("/")}>
                Skip for now
              </Button>
              <Button type="submit" isLoading={busy}>
                Submit for review
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
