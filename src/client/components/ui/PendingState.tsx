import { Clock3, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";

export function PendingState({ kind = "page" }: { kind?: "page" | "feature" }) {
  return (
    <EmptyState
      icon={<Clock3 size={22} />}
      title="Your account is pending approval"
      description={
        kind === "feature"
          ? "Once an Inculcate admin approves your application, this section will unlock automatically. While you wait, complete your KYC and explore the rest of the suite."
          : "Once an Inculcate admin reviews your application, your dashboard, links, earnings and community chat will all unlock."
      }
      action={
        <div className="flex gap-2">
          <Link to="/onboarding">
            <Button leftIcon={<ShieldCheck size={14} />}>Complete onboarding</Button>
          </Link>
        </div>
      }
    />
  );
}
