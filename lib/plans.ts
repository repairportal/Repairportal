// Placeholder pricing. Change names, prices and limits here; the website and billing pages read from this file.
export const PLANS = [
  { id: "starter", name: "Starter", price: 59, blurb: "For a single shop getting off spreadsheets or legacy software.", features: ["1 location", "Up to 3 staff logins", "Tickets, check-in, POS and invoices", "Inventory and reports", "Customer status page"], env: "STRIPE_PRICE_STARTER" },
  { id: "pro", name: "Pro", price: 99, blurb: "For busy shops that live on the phone.", features: ["Everything in Starter", "Up to 10 staff logins", "Two-way texting and calls in the POS", "AI receptionist for missed calls", "Review replies and owner alerts"], env: "STRIPE_PRICE_PRO", popular: true },
  { id: "multi", name: "Multi-store", price: 179, blurb: "For owners running more than one location.", features: ["Everything in Pro", "Up to 5 locations", "Unlimited staff logins", "Finance portal and sales tax reports", "Priority support"], env: "STRIPE_PRICE_MULTI" },
] as const;
export const TRIAL_DAYS = 14;
