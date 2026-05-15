// Thin fetch wrapper. All responses follow either { ok: true, data } or
// { error: true, code, message }. The wrapper throws an ApiError on the
// error variant so callers can use try/catch cleanly.

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const init: RequestInit = {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  };
  if (body !== undefined) init.body = JSON.stringify(body);

  const res = await fetch(path, init);
  const json = await res.json().catch(() => ({})) as
    | { ok: true; data: T }
    | { error: true; code: string; message: string };

  if (!res.ok || ("error" in json && json.error)) {
    const e = json as { code?: string; message?: string };
    throw new ApiError(e.message ?? "Request failed", e.code ?? "unknown", res.status);
  }
  return (json as { ok: true; data: T }).data;
}

export const api = {
  get: <T,>(path: string) => request<T>("GET", path),
  post: <T,>(path: string, body?: unknown) => request<T>("POST", path, body),
  del: <T,>(path: string) => request<T>("DELETE", path),
};
