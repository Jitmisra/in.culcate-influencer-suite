import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface State<T> {
  data: T | null;
  loading: boolean;
  pending: boolean;
  error: string | null;
}

// Fetches an influencer-scoped API, but:
//   - skips entirely when the user is still `pending` (so we don't 403 in console)
//   - catches errors so we never leak Unhandled Promise Rejection
//   - returns `pending: true` so the page can render the right empty state
export function useInfluencerFetch<T>(path: string, deps: unknown[] = []): State<T> & { reload: () => void } {
  const { user } = useAuth();
  const [state, setState] = useState<State<T>>({
    data: null,
    loading: true,
    pending: false,
    error: null,
  });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setState({ data: null, loading: false, pending: false, error: null });
      return;
    }
    if (user.role === "influencer" && user.status !== "approved") {
      setState({ data: null, loading: false, pending: true, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    api
      .get<T>(path)
      .then((d) => {
        if (cancelled) return;
        setState({ data: d, loading: false, pending: false, error: null });
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.code === "pending_approval") {
          setState({ data: null, loading: false, pending: true, error: null });
          return;
        }
        setState({
          data: null,
          loading: false,
          pending: false,
          error: e instanceof Error ? e.message : "Could not load",
        });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.status, path, nonce, ...deps]);

  return { ...state, reload: () => setNonce((n) => n + 1) };
}
