import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, User } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api";

export function Signup() {
  const { signup } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await signup(email, password, name || undefined);
      nav("/onboarding");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen brand-pattern flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Logo />
        <h2 className="mt-8 font-display text-3xl text-ink">Create your account</h2>
        <p className="mt-1 text-sm text-ink/55">
          You're moments away from sharing stories. New influencers are reviewed by our team before going live.
        </p>

        <form onSubmit={submit} className="mt-8 space-y-4">
          <Input
            label="Your name"
            placeholder="e.g. Anjali Rao"
            leftIcon={<User size={16} />}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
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
            autoComplete="new-password"
            minLength={8}
            placeholder="At least 8 characters"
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
            Create account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-ink/55">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-ink hover:text-lotus">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
