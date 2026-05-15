import type { Env } from "./env";
import { businessConstants } from "./env";

export type ProductType = "story" | "subscription";

// Resolve commission for a (influencerId, productType) pair, preferring an
// influencer-specific override, then the global default for the product, then
// the env fallback. Returns INR (integer).
export async function resolveCommissionInr(
  env: Env,
  influencerId: string,
  productType: ProductType,
): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT amount_inr
       FROM commission_rates
      WHERE product_type = ?
        AND (influencer_id = ? OR influencer_id IS NULL)
      ORDER BY influencer_id IS NULL ASC
      LIMIT 1`,
  )
    .bind(productType, influencerId)
    .first<{ amount_inr: number }>();
  if (row?.amount_inr != null) return row.amount_inr;
  return businessConstants(env).commissionInr;
}

// Map a product_type string (which arrives from the launch site) to the
// canonical 'story' | 'subscription' value the rates table expects. The
// launch site uses { 'story' | 'subscription' }, but we accept a few aliases.
export function normalizeProductType(raw: string | undefined): ProductType {
  if (!raw) return "story";
  const v = raw.toLowerCase();
  if (v.startsWith("sub") || v.includes("weekly") || v.includes("pass")) return "subscription";
  return "story";
}
