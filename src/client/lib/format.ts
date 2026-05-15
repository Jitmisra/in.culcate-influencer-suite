// Display formatters. All money in INR (₹), all dates in IST (per PRD §8).

export function formatInr(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number): string {
  return Number(value || 0).toLocaleString("en-IN");
}

export function formatPct(value: number, digits = 1): string {
  return `${(value || 0).toFixed(digits)}%`;
}

const IST_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const IST_TIME_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDateIST(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  return IST_FORMATTER.format(d);
}

export function formatDateTimeIST(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  return IST_TIME_FORMATTER.format(d);
}

export function formatRelative(input: string | Date): string {
  const d = typeof input === "string" ? new Date(input) : input;
  const sec = (Date.now() - d.getTime()) / 1000;
  if (sec < 60) return "just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  if (sec < 604800) return `${Math.floor(sec / 86400)}d ago`;
  return formatDateIST(d);
}
