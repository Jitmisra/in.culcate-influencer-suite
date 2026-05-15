// Cloudflare bindings + variable env. All numeric/business knobs live here so
// they're reachable through one typed `c.env` accessor across the worker.

export interface Env {
  // Bindings
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
  ASSETS: Fetcher;
  CHAT_ROOM: DurableObjectNamespace;

  // Vars
  APP_ENV: string;
  APP_BASE_URL: string;
  SESSION_COOKIE_DOMAIN: string;
  ATTRIBUTION_WINDOW_DAYS: string;
  COMMISSION_AMOUNT_INR: string;
  SUBSCRIPTION_PRICE_INR: string;
  MIN_PAYOUT_THRESHOLD_INR: string;
  REFUND_CLAWBACK_DAYS: string;
  TDS_PERCENTAGE: string;
  TDS_THRESHOLD_INR: string;
  PAYOUT_RAIL: string;
  CHAT_PROVIDER: string;
  EMAIL_PROVIDER: string;

  // WhatsApp deep-link target (E.164 without +, e.g. "918012345678").
  // /r/:code redirects to wa.me/$WA_BIZ_NUMBER?text=hi+ref:<code>.
  WA_BIZ_NUMBER?: string;

  // Secrets
  JWT_SECRET?: string;
  GOOGLE_OAUTH_CLIENT_ID?: string;
  GOOGLE_OAUTH_CLIENT_SECRET?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_X_ACCOUNT_NUMBER?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

export function num(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function businessConstants(env: Env) {
  return {
    attributionWindowDays: num(env.ATTRIBUTION_WINDOW_DAYS, 30),
    commissionInr: num(env.COMMISSION_AMOUNT_INR, 50),
    subscriptionPriceInr: num(env.SUBSCRIPTION_PRICE_INR, 90),
    minPayoutInr: num(env.MIN_PAYOUT_THRESHOLD_INR, 100),
    refundClawbackDays: num(env.REFUND_CLAWBACK_DAYS, 7),
    tdsPct: num(env.TDS_PERCENTAGE, 5),
    tdsThresholdInr: num(env.TDS_THRESHOLD_INR, 15000),
  };
}
