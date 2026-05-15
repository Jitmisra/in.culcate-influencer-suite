// Shared types used by both client and worker. Keep this file dependency-free
// (no imports of runtime libs) so it's safe to import from either context.

export type UserRole = "influencer" | "super_admin" | "subscriber";

export type InfluencerStatus =
  | "pending"
  | "approved"
  | "muted"
  | "banned"
  | "rejected";

export type CommissionStatus =
  | "pending"
  | "available"
  | "paid_out"
  | "reversed";

export type PayoutStatus = "pending" | "processing" | "paid" | "failed";

export type ReferralStatus =
  | "signed_up"
  | "converted"
  | "refunded"
  | "clawed_back";

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  influencerId?: string;
  status?: InfluencerStatus;
}

export interface ReferralCode {
  id: string;
  code: string;
  label: string | null;
  is_active: boolean;
  created_at: string;
  clicks: number;
  signups: number;
  conversions: number;
  earnings: number;
}

export interface DashboardKPIs {
  totalClicks: number;
  signups: number;
  paidConversions: number;
  pendingEarnings: number;
  lifetimeEarnings: number;
  projectedMonthEnd: number;
}

export interface FunnelStep {
  label: string;
  value: number;
  dropOffPct: number;
}

export interface TimeSeriesPoint {
  date: string; // YYYY-MM-DD
  clicks: number;
  signups: number;
  conversions: number;
  earnings: number;
}

export interface DashboardResponse {
  range: "7d" | "30d" | "90d" | "all" | "custom";
  kpis: DashboardKPIs;
  funnel: FunnelStep[];
  series: TimeSeriesPoint[];
  links: ReferralCode[];
  recentActivity: ActivityEvent[];
}

export type ActivityEvent =
  | {
      type: "click";
      ts: string;
      code: string;
      utm_source?: string | null;
    }
  | {
      type: "signup";
      ts: string;
      code: string;
      userMasked: string;
    }
  | {
      type: "conversion";
      ts: string;
      code: string;
      amount: number;
      userMasked: string;
    };

export interface EarningEntry {
  id: string;
  date: string;
  amount: number;
  status: CommissionStatus;
  referredUserMasked: string;
  payoutId: string | null;
}

export interface PayoutEntry {
  id: string;
  cycleStart: string;
  cycleEnd: string;
  gross: number;
  tds: number;
  net: number;
  status: PayoutStatus;
  rail: string;
  rail_reference: string | null;
  statement_url: string | null;
  paid_at: string | null;
}

export interface AssetItem {
  id: string;
  title: string;
  description: string | null;
  asset_type: "logo" | "banner" | "video" | "screenshot" | "caption" | "guideline";
  platform_tags: string[];
  caption: string | null;
  preview_url: string | null;
  download_url: string;
  size_bytes: number | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  senderRole: UserRole;
  body: string;
  attachmentUrl: string | null;
  isPinned: boolean;
  createdAt: string;
  deletedAt: string | null;
}

export interface ChatPresence {
  userId: string;
  displayName: string;
  role: UserRole;
}

// WebSocket protocol — client ↔ ChatRoom Durable Object
export type WSClientMessage =
  | { type: "hello"; token: string }
  | { type: "message"; body: string; attachmentUrl?: string | null; clientId: string }
  | { type: "delete"; messageId: string }
  | { type: "typing"; on: boolean };

export type WSServerMessage =
  | { type: "ready"; presence: ChatPresence[]; pinned: ChatMessage | null }
  | { type: "message"; message: ChatMessage }
  | { type: "delete"; messageId: string }
  | { type: "presence"; presence: ChatPresence[] }
  | { type: "typing"; userId: string; displayName: string; on: boolean }
  | { type: "error"; code: string; detail?: string };

export interface ApiError {
  error: true;
  code: string;
  message: string;
}

export interface OkResult<T = unknown> {
  ok: true;
  data: T;
}

// ============= Public business constants (mirrored from env, used in UI) =============
export const BRAND = {
  appName: "Inculcate Kids",
  suiteName: "Influencer Suite",
  tagline: "Stories that travel through generations.",
};
