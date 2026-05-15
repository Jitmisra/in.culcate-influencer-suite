import { useEffect, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface Me {
  id: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string | null;
  influencerId: string | null;
  kyc: {
    fullName: string | null;
    upiId: string | null;
    mobile: string | null;
    pan: string | null;
  };
}

export function Profile() {
  const { user } = useAuth();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    void api.get<Me>("/api/auth/me").then(setMe);
  }, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-3xl text-ink">Profile</h2>
        <p className="text-ink/55 text-sm mt-1">Account info and payout details.</p>
      </div>

      <Card>
        <CardHeader title="Account" />
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <Field label="Display name" value={me?.displayName ?? user?.displayName ?? "—"} />
          <Field label="Email" value={me?.email ?? user?.email ?? "—"} />
          <Field label="Role" value={me?.role ?? user?.role ?? "—"} />
          <Field
            label="Status"
            value={
              <Badge
                tone={
                  me?.status === "approved"
                    ? "success"
                    : me?.status === "pending"
                    ? "warning"
                    : "neutral"
                }
              >
                {me?.status ?? "—"}
              </Badge>
            }
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="KYC & payout" subtitle="Update via Onboarding to change" />
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" value={me?.kyc.fullName ?? "—"} />
          <Field label="Mobile" value={me?.kyc.mobile ?? "—"} />
          <Field label="UPI ID" value={me?.kyc.upiId ?? "—"} />
          <Field
            label="PAN"
            value={me?.kyc.pan ? `••••${me.kyc.pan.slice(-4)}` : "—"}
          />
        </CardBody>
      </Card>
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-cream-100/40 p-3">
      <div className="text-[11px] uppercase tracking-wider text-ink/45 font-semibold">
        {label}
      </div>
      <div className="mt-0.5 text-ink">{value}</div>
    </div>
  );
}
