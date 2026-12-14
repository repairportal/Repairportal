// Plans, prices and limits. Change names, prices and limits here; the website, billing page,
// Stripe checkout and feature gates all read from this file.
// Prices are in whole US dollars per month. Changing a price here creates a new Stripe price
// automatically the next time someone checks out (existing subscribers keep their old price).

/** Modules that can be switched on per plan. Other module threads gate on these with hasFeature(). */
export type Feature = "core" | "phone" | "reviews" | "finance";

type Plan = {
  id: "starter" | "pro" | "multi";
  name: string;
  price: number;
  blurb: string;
  features: readonly string[];
  /** Optional override: a Stripe price ID (price_...) in this env var wins over the auto-created price. */
  env: string;
  popular?: boolean;
  /** Staff logins including the owner. null = unlimited */
  maxStaff: number | null;
  maxLocations: number;
  modules: readonly Feature[];
};

export const PLANS: readonly Plan[] = [
  {
    id: "starter", name: "Starter", price: 59, env: "STRIPE_PRICE_STARTER",
    blurb: "For a single shop getting off spreadsheets or legacy software.",
    features: ["1 location", "Up to 3 staff logins", "Tickets, check-in, register and invoices", "Inventory and supplier price lists", "Reports and customer status page"],
    maxStaff: 3, maxLocations: 1, modules: ["core"],
  },
  {
    id: "pro", name: "Pro", price: 99, env: "STRIPE_PRICE_PRO", popular: true,
    blurb: "For busy shops that live on the phone.",
    features: ["Everything in Starter", "Up to 10 staff logins", "Two-way texting and calls in the POS", "AI receptionist for missed calls", "AI review replies and owner alerts"],
    maxStaff: 10, maxLocations: 1, modules: ["core", "phone", "reviews"],
  },
  {
    id: "multi", name: "Multi-store", price: 179, env: "STRIPE_PRICE_MULTI",
    blurb: "For owners running more than one location.",
    features: ["Everything in Pro", "Up to 5 locations", "Unlimited staff logins", "Finance portal, payroll, time clock and sales tax reports", "Priority support"],
    maxStaff: null, maxLocations: 5, modules: ["core", "phone", "reviews", "finance"],
  },
];
export const TRIAL_DAYS = 14;

export const planOf = (id: string | null | undefined) => PLANS.find((p) => p.id === id) ?? PLANS[0];
