"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { appUrl, portalConfigId, priceIdFor, stripe } from "@/lib/stripe";

const BILLING = "/app/settings/billing";

export async function startCheckout(fd: FormData) {
  const { store, user } = await requireStore(["OWNER"], { allowLocked: true });
  if (!stripe) redirect(`${BILLING}?error=not-configured`);
  const plan = PLANS.find((p) => p.id === fd.get("plan"));
  if (!plan) redirect(`${BILLING}?error=price`);

  // Already subscribed: plan changes, card updates and cancellations happen in Stripe's portal.
  if (store.stripeSubscriptionId && (store.subStatus === "ACTIVE" || store.subStatus === "PAST_DUE")) return openPortal();

  let price: string;
  try {
    price = await priceIdFor(plan.id);
  } catch (e) {
    console.error("Stripe price setup failed", e instanceof Error ? e.message : e);
    redirect(`${BILLING}?error=price`);
  }

  let customer = store.stripeCustomerId;
  if (!customer) {
    const c = await stripe.customers.create({ name: store.name, email: user.email, metadata: { storeId: store.id } });
    customer = c.id;
    await prisma.store.update({ where: { id: store.id }, data: { stripeCustomerId: customer } });
  }

  // Subscribing during the free trial keeps the remaining trial days: the first charge happens when the trial ends.
  const trialLeft = store.subStatus === "TRIALING" ? store.trialEndsAt.getTime() - Date.now() : 0;
  const trial_end = trialLeft > 2 * 864e5 ? Math.floor(store.trialEndsAt.getTime() / 1000) : undefined;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: store.id,
    line_items: [{ price, quantity: 1 }],
    allow_promotion_codes: true,
    customer_update: { name: "auto", address: "auto" },
    subscription_data: { metadata: { storeId: store.id, plan: plan.id }, ...(trial_end ? { trial_end } : {}) },
    metadata: { storeId: store.id, plan: plan.id },
    success_url: `${appUrl()}${BILLING}?success=1`,
    cancel_url: `${appUrl()}${BILLING}`,
  });
  redirect(session.url!);
}

export async function openPortal() {
  const { store } = await requireStore(["OWNER"], { allowLocked: true });
  if (!stripe || !store.stripeCustomerId) redirect(BILLING);
  let url: string;
  try {
    const configuration = await portalConfigId();
    const s = await stripe.billingPortal.sessions.create({ customer: store.stripeCustomerId, configuration, return_url: `${appUrl()}${BILLING}` });
    url = s.url;
  } catch (e) {
    console.error("Stripe portal failed", e instanceof Error ? e.message : e);
    redirect(`${BILLING}?error=portal`);
  }
  redirect(url);
}
