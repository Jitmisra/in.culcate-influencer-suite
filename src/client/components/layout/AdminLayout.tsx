import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Users,
  Wallet,
  ScrollText,
  Image,
  MessageCircle,
  ShieldAlert,
  ArrowLeft,
  LogOut,
  Percent,
  Inbox,
} from "lucide-react";
import { Logo } from "../ui/Logo";
import { Button } from "../ui/Button";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/cn";

const adminNav = [
  { to: "/admin/influencers", label: "Influencers", icon: Users },
  { to: "/admin/commissions", label: "Commissions", icon: Percent },
  { to: "/admin/payouts", label: "Payouts", icon: Wallet },
  { to: "/admin/ledger", label: "Ledger", icon: ScrollText },
  { to: "/admin/assets", label: "Assets", icon: Image },
  { to: "/admin/threads", label: "Inbox", icon: Inbox },
  { to: "/admin/chat", label: "Community", icon: MessageCircle },
  { to: "/admin/fraud", label: "Fraud", icon: ShieldAlert },
];

export function AdminLayout() {
  const { logout, user } = useAuth();
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-ink text-cream">
      <header className="border-b border-cream/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <Logo variant="ink" />
            <div className="hidden sm:block h-6 w-px bg-cream/15" />
            <span className="font-display text-base text-cream/90 hidden sm:inline">
              Admin Console
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => nav("/")} className="text-cream hover:bg-cream/10">
              <ArrowLeft size={14} /> Back to suite
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await logout();
                nav("/login");
              }}
              className="text-cream hover:bg-cream/10"
            >
              <LogOut size={14} /> Logout
            </Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 px-4 overflow-x-auto">
          {adminNav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
                  isActive
                    ? "border-lotus text-cream"
                    : "border-transparent text-cream/60 hover:text-cream",
                )
              }
            >
              <n.icon size={16} /> {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl p-6">
        <div className="rounded-2xl bg-cream-50 text-ink p-6 shadow-soft animate-fade-in">
          <Outlet />
        </div>
      </main>
      <div className="text-center text-cream/40 text-xs pb-6">
        Logged in as {user?.email}
      </div>
    </div>
  );
}
