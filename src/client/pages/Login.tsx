import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, Sparkles } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api";

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const u = await login(email, password);
      nav(u.role === "super_admin" ? "/admin" : "/");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen brand-pattern grid lg:grid-cols-2">
      {/* Left: hero */}
      <div className="hidden lg:flex flex-col justify-between p-12 relative overflow-hidden">
        <Logo />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-xs font-semibold text-ink/80 backdrop-blur">
            <Sparkles size={12} className="text-lotus" />
            Inculcate Kids · Influencer Suite
          </div>
          <h1 className="mt-4 font-display text-5xl text-ink leading-[1.05]">
            Stories that travel<br />
            <span className="text-petal-gradient">across generations.</span>
          </h1>
          <p className="mt-4 max-w-md text-ink/60 text-base">
            Help us bring Nani-Nana storytelling to kids everywhere — and earn a share for every story-loving family you bring along.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 max-w-md">
            <Stat label="per signup" value="₹50" tone="marigold" />
            <Stat label="attribution window" value="30d" tone="sky" />
            <Stat label="payout" value="Monthly" tone="lotus" />
          </div>
        </div>
        <div className="text-xs text-ink/40 relative z-10">
          © {new Date().getFullYear()} Inculcate Technologies. All rights reserved.
        </div>
      </div>

      {/* Right: form */}
      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <Logo />
          </div>
          <h2 className="font-display text-3xl text-ink">Welcome back</h2>
          <p className="mt-1 text-ink/55 text-sm">
            Sign in to track your referrals, earnings and community chat.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <Input
              label="Email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              leftIcon={<Mail size={16} />}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              leftIcon={<Lock size={16} />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {err && (
              <div className="rounded-xl bg-marigold/10 px-3 py-2 text-sm text-marigold-dark">
                {err}
              </div>
            )}
            <Button type="submit" size="lg" isLoading={busy} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-ink/55">
            Got an invite?{" "}
            <Link to="/signup" className="font-semibold text-ink hover:text-lotus">
              Create your account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label, tone }: { value: string; label: string; tone: "marigold" | "sky" | "lotus" }) {
  const map = {
    marigold: "from-marigold to-marigold-light",
    sky: "from-sky to-sky-light",
    lotus: "from-lotus to-lotus-light",
  } as const;
  return (
    <div className="rounded-2xl bg-white/80 p-4 backdrop-blur border border-ink/5">
      <div className={`font-display text-2xl bg-gradient-to-br ${map[tone]} bg-clip-text text-transparent`}>
        {value}
      </div>
      <div className="text-[11px] uppercase tracking-wider text-ink/50 mt-1">{label}</div>
    </div>
  );
}
