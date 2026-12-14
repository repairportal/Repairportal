import "server-only";
import Stripe from "stripe";
import { PLANS, planOf } from "./plans";

export const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
export const appUrl = () =>
  process.env.APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

const lookupKey = (p: (typeof PLANS)[number]) => `rp_${p.id}_monthly_${p.price * 100}`;

/**
 * Stripe price for a plan. Uses STRIPE_PRICE_<PLAN> if set; otherwise finds or creates a monthly
 * price in Stripe from lib/plans.ts, so the owner never has to copy price IDs around.
 */
export async function priceIdFor(planId: string): Promise<string> {
  if (!stripe) throw new Error("Stripe not configured");
  const plan = planOf(planId);
  const fixed = process.env[plan.env];
  if (fixed) return fixed;
  const key = lookupKey(plan);
  const found = await stripe.prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const productId = `repairportal_${plan.id}`;
  try {
    await stripe.products.retrieve(productId);
    await stripe.products.update(productId, { name: `Repairportal ${plan.name}`, active: true });
  } catch {
    await stripe.products.create({ id: productId, name: `Repairportal ${plan.name}`, metadata: { plan: plan.id } });
  }
  const price = await stripe.prices.create({
    product: productId,
    currency: "usd",
    unit_amount: plan.price * 100,
    recurring: { interval: "month" },
    lookup_key: key,
    transfer_lookup_key: true,
    metadata: { plan: plan.id },
  });
  return price.id;
}

/** Which plan a Stripe price belongs to (env override, price metadata, or lookup key). */
export function planFromPrice(price: Stripe.Price | string | null | undefined): string | null {
  if (!price || typeof price === "string") return PLANS.find((p) => price && process.env[p.env] === price)?.id ?? null;
  const byEnv = PLANS.find((p) => process.env[p.env] === price.id);
  if (byEnv) return byEnv.id;
  const meta = price.metadata?.plan;
  if (meta && PLANS.some((p) => p.id === meta)) return meta;
  const m = price.lookup_key?.match(/^rp_([a-z]+)_/);
  return m && PLANS.some((p) => p.id === m[1]) ? m[1] : null;
}

/**
 * Customer-portal settings created through the API, so the owner doesn't have to configure the
 * portal in the Stripe dashboard: update card, see invoices, switch between plans, cancel at period end.
 * A new configuration is made whenever the set of plan prices changes.
 */
export async function portalConfigId(): Promise<string> {
  if (!stripe) throw new Error("Stripe not configured");
  const prices = await Promise.all(PLANS.map((p) => priceIdFor(p.id)));
  const key = prices.join(",");
  const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const hit = existing.data.find((c) => c.metadata?.rp_prices === key);
  if (hit) return hit.id;
  const products = await Promise.all(
    prices.map(async (id) => {
      const price = await stripe!.prices.retrieve(id);
      return { product: typeof price.product === "string" ? price.product : price.product.id, prices: [id] };
    }),
  );
  const conf = await stripe.billingPortal.configurations.create({
    business_profile: { headline: "Repairportal billing" },
    metadata: { rp_prices: key },
    features: {
      customer_update: { enabled: true, allowed_updates: ["email", "address", "name", "phone", "tax_id"] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: true, options: ["too_expensive", "missing_features", "switched_service", "unused", "other"] } },
      subscription_update: { enabled: true, default_allowed_updates: ["price"], proration_behavior: "create_prorations", products },
    },
  });
  return conf.id;
}
