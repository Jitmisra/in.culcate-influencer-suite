import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Link2,
  IndianRupee,
  Wallet,
  Image,
  MessageCircle,
  HeadphonesIcon,
  Menu,
  X,
  LogOut,
  User,
  Shield,
} from "lucide-react";
import { Logo } from "../ui/Logo";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { NotificationBell } from "../ui/NotificationBell";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/cn";

const nav = [
  { to: "/", end: true, label: "Analytics", icon: BarChart3 },
  { to: "/links", label: "Links", icon: Link2 },
  { to: "/earnings", label: "Earnings", icon: IndianRupee },
  { to: "/payouts", label: "Payouts", icon: Wallet },
  { to: "/assets", label: "Assets", icon: Image },
  { to: "/community", label: "Community", icon: MessageCircle },
  { to: "/admin-chat", label: "Talk to admin", icon: HeadphonesIcon },
];

export function SuiteLayout() {
  const { user, logout } = useAuth();
  const nav$ = useNavigate();
  const [open, setOpen] = useState(false);

  const isPending = user?.status === "pending";

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 w-64 transform border-r border-ink/5 bg-white/85 backdrop-blur-md transition-transform",
          "md:relative md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Logo />
          <button
            className="md:hidden text-ink/60"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>
        <nav className="px-3 py-2 space-y-0.5">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-ink text-cream shadow-soft"
                    : "text-ink/70 hover:bg-ink/5 hover:text-ink",
                )
              }
            >
              <n.icon size={18} />
              <span>{n.label}</span>
            </NavLink>
          ))}
          {user?.role === "super_admin" && (
            <NavLink
              to="/admin"
              className="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-ink/70 hover:bg-lotus/10 hover:text-lotus mt-4"
            >
              <Shield size={18} />
              <span>Admin Console</span>
            </NavLink>
          )}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4">
          <div className="rounded-2xl border border-ink/10 bg-cream-100/60 p-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-petal-gradient text-white font-display">
                {user?.displayName?.[0]?.toUpperCase() ?? user?.email?.[0]?.toUpperCase() ?? "I"}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-ink">
                  {user?.displayName ?? user?.email}
                </div>
                <div className="truncate text-[11px] text-ink/50">
                  {user?.email}
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button size="sm" variant="ghost" onClick={() => nav$("/profile")} className="justify-center">
                <User size={14} /> Profile
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await logout();
                  nav$("/login");
                }}
                className="justify-center"
              >
                <LogOut size={14} /> Logout
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-ink/5 bg-cream-50/85 backdrop-blur px-4 md:px-8">
          <button
            className="md:hidden text-ink/60"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={22} />
          </button>
          <div className="hidden md:block">
            <h1 className="font-display text-xl text-ink leading-tight">
              {greetingForHour()}, {user?.displayName?.split(" ")[0] ?? "creator"} 🌸
            </h1>
            <p className="text-xs text-ink/50">
              Welcome back to the Inculcate Kids Influencer Suite.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge tone="brand">{user?.role === "super_admin" ? "Admin" : isPending ? "Pending approval" : "Approved"}</Badge>
            <NotificationBell />
          </div>
        </header>

        {isPending && (
          <div className="mx-4 mt-4 md:mx-8 rounded-2xl bg-sun/15 border border-sun/30 px-4 py-3 text-sm text-ink/80 flex items-start gap-3">
            <span className="text-2xl">⏳</span>
            <div>
              <div className="font-semibold">Your account is awaiting approval.</div>
              <div className="text-ink/55">
                Once an Inculcate admin reviews your application, you'll be able to generate links, see live earnings, and join the community chat.
                In the meantime, you can complete your{" "}
                <a className="underline" href="/onboarding">KYC details</a>.
              </div>
            </div>
          </div>
        )}

        <div className="p-4 md:p-8 animate-fade-in">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function greetingForHour(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Hello";
}
