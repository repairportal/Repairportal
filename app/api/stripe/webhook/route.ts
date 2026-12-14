import type Stripe from "stripe";
import type { SubStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

const MAP: Record<string, SubStatus> = { active: "ACTIVE", trialing: "ACTIVE", past_due: "PAST_DUE", unpaid: "PAST_DUE", canceled: "CANCELED", incomplete_expired: "CANCELED" };

export async function POST(req: Request) {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return new Response("Billing not configured", { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  if (event.type.startsWith("customer.subscription.")) {
    const sub = event.data.object as Stripe.Subscription;
    const storeId = sub.metadata?.storeId;
    const status = MAP[sub.status];
    if (storeId && status) {
      await prisma.store.updateMany({
        where: { id: storeId },
        data: { subStatus: event.type === "customer.subscription.deleted" ? "CANCELED" : status, stripeSubscriptionId: sub.id, ...(sub.metadata?.plan ? { plan: sub.metadata.plan } : {}) },
      });
    }
  }
  return new Response("ok");
}
