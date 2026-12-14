"use server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { appUrl, stripe } from "@/lib/stripe";

export async function startCheckout(fd: FormData) {
  const { store, user } = await requireStore(["OWNER"]);
  if (!stripe) redirect("/app/settings/billing?error=not-configured");
  const plan = PLANS.find((p) => p.id === fd.get("plan"));
  const price = plan && process.env[plan.env];
  if (!plan || !price) redirect("/app/settings/billing?error=price");
  let customer = store.stripeCustomerId;
  if (!customer) {
    const c = await stripe.customers.create({ name: store.name, email: user.email, metadata: { storeId: store.id } });
    customer = c.id;
    await prisma.store.update({ where: { id: store.id }, data: { stripeCustomerId: customer } });
  }
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: store.id,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { storeId: store.id, plan: plan.id } },
    success_url: `${appUrl()}/app/settings/billing?success=1`,
    cancel_url: `${appUrl()}/app/settings/billing`,
  });
  redirect(session.url!);
}

export async function openPortal() {
  const { store } = await requireStore(["OWNER"]);
  if (!stripe || !store.stripeCustomerId) redirect("/app/settings/billing");
  const s = await stripe.billingPortal.sessions.create({ customer: store.stripeCustomerId, return_url: `${appUrl()}/app/settings/billing` });
  redirect(s.url);
}
