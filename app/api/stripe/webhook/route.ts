import type Stripe from "stripe";
import type { SubStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { planFromPrice, stripe } from "@/lib/stripe";

// Stripe subscription status -> shop status. "unpaid" and "paused" lock the shop like a cancellation;
// "past_due" keeps it working while Stripe retries the card. "incomplete" (first payment pending) is ignored.
const MAP: Record<string, SubStatus> = {
  active: "ACTIVE",
  trialing: "ACTIVE", // card on file, first charge when the free trial ends
  past_due: "PAST_DUE",
  unpaid: "CANCELED",
  paused: "CANCELED",
  canceled: "CANCELED",
  incomplete_expired: "CANCELED",
};

const idOf = (x: string | { id: string } | null | undefined) => (typeof x === "string" ? x : x?.id ?? null);

async function syncSubscription(sub: Stripe.Subscription, deleted: boolean) {
  const customer = idOf(sub.customer);
  if (!customer) return;
  // The store is resolved from our stored customer mapping, never from event metadata alone.
  const store = await prisma.store.findUnique({ where: { stripeCustomerId: customer } });
  if (!store) return;
  // Ignore events about an older subscription once the shop has moved to a newer one.
  if (store.stripeSubscriptionId && store.stripeSubscriptionId !== sub.id && (deleted || !["active", "trialing", "past_due"].includes(sub.status))) return;
  const status = deleted ? "CANCELED" : MAP[sub.status];
  if (!status) return;
  const plan = planFromPrice(sub.items.data[0]?.price) ?? sub.metadata?.plan ?? null;
  await prisma.store.update({
    where: { id: store.id },
    data: { subStatus: status, stripeSubscriptionId: sub.id, ...(plan ? { plan } : {}) },
  });
}

export async function POST(req: Request) {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return new Response("Billing not configured", { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  switch (event.type) {
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      await syncSubscription(event.data.object, event.type === "customer.subscription.deleted");
      break;
    case "checkout.session.completed": {
      // Activate straight away instead of waiting for the subscription event.
      const s = event.data.object;
      const subId = idOf(s.subscription);
      if (s.mode === "subscription" && subId) await syncSubscription(await stripe.subscriptions.retrieve(subId), false);
      break;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      // Keeps status right after a retry succeeds or a renewal fails.
      const inv = event.data.object;
      const subId = idOf(inv.parent?.subscription_details?.subscription);
      if (subId) await syncSubscription(await stripe.subscriptions.retrieve(subId), false);
      break;
    }
  }
  return new Response("ok");
}
