import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./lib/auth-context";
import { Login } from "./pages/Login";
import { Signup } from "./pages/Signup";
import { Onboarding } from "./pages/Onboarding";
import { SuiteLayout } from "./components/layout/SuiteLayout";
import { Dashboard } from "./pages/Dashboard";
import { Links } from "./pages/Links";
import { Earnings } from "./pages/Earnings";
import { Payouts } from "./pages/Payouts";
import { Assets } from "./pages/Assets";
import { Community } from "./pages/Community";
import { AdminChatWithMe } from "./pages/AdminChatWithMe";
import { Profile } from "./pages/Profile";
import { AdminLayout } from "./components/layout/AdminLayout";
import { AdminInfluencers } from "./pages/admin/AdminInfluencers";
import { AdminCommissions } from "./pages/admin/AdminCommissions";
import { AdminThreads } from "./pages/admin/AdminThreads";
import { AdminPayouts } from "./pages/admin/AdminPayouts";
import { AdminLedger } from "./pages/admin/AdminLedger";
import { AdminAssets } from "./pages/admin/AdminAssets";
import { AdminChat } from "./pages/admin/AdminChat";
import { AdminFraud } from "./pages/admin/AdminFraud";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-cream-50">
        <div className="text-ink/40 text-sm">Loading…</div>
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/signup" element={user ? <Navigate to="/" replace /> : <Signup />} />

      {/* Admins skip the influencer suite entirely. */}
      <Route element={<ProtectedRoute />}>
        <Route element={<SuiteLayout />}>
          <Route index element={<AdminRedirect><Dashboard /></AdminRedirect>} />
          <Route path="/links" element={<AdminRedirect><Links /></AdminRedirect>} />
          <Route path="/earnings" element={<AdminRedirect><Earnings /></AdminRedirect>} />
          <Route path="/payouts" element={<AdminRedirect><Payouts /></AdminRedirect>} />
          <Route path="/assets" element={<AdminRedirect><Assets /></AdminRedirect>} />
          <Route path="/community" element={<Community />} />
          <Route path="/admin-chat" element={<AdminRedirect><AdminChatWithMe /></AdminRedirect>} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/onboarding" element={<Onboarding />} />
        </Route>
      </Route>

      {/* Admin */}
      <Route element={<ProtectedRoute requireRole="super_admin" />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<Navigate to="/admin/influencers" replace />} />
          <Route path="/admin/influencers" element={<AdminInfluencers />} />
          <Route path="/admin/commissions" element={<AdminCommissions />} />
          <Route path="/admin/payouts" element={<AdminPayouts />} />
          <Route path="/admin/ledger" element={<AdminLedger />} />
          <Route path="/admin/assets" element={<AdminAssets />} />
          <Route path="/admin/threads" element={<AdminThreads />} />
          <Route path="/admin/chat" element={<AdminChat />} />
          <Route path="/admin/fraud" element={<AdminFraud />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function ProtectedRoute({ requireRole }: { requireRole?: "super_admin" }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (requireRole && user.role !== requireRole) return <Navigate to="/" replace />;
  return <Outlet />;
}

// Super-admins shouldn't waste time on influencer-only screens — punt them to /admin.
function AdminRedirect({ children }: { children: React.ReactElement }) {
  const { user } = useAuth();
  if (user?.role === "super_admin") return <Navigate to="/admin" replace />;
  return children;
}

