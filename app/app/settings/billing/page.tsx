import { requireStore } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PLANS, planOf } from "@/lib/plans";
import { canWrite, trialOver } from "@/lib/billing";
import { stripe } from "@/lib/stripe";
import { openPortal, startCheckout } from "@/app/actions/billing";

export const metadata = { title: "Billing" };
const LABEL = { TRIALING: "Free trial", ACTIVE: "Active", PAST_DUE: "Payment failed, retrying", CANCELED: "Canceled" };
const day = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export default async function Billing({ searchParams }: { searchParams: Promise<{ success?: string; error?: string; locked?: string }> }) {
  const { store, role } = await requireStore();
  const sp = await searchParams;
  const owner = role === "OWNER";
  const subscribed = !!store.stripeSubscriptionId && (store.subStatus === "ACTIVE" || store.subStatus === "PAST_DUE");
  const staff = await prisma.membership.count({ where: { storeId: store.id } });
  const current = planOf(store.plan);
  const status = trialOver(store) ? "Free trial ended" : LABEL[store.subStatus];
  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      <h1>Plan and billing</h1>
      {sp.locked && !canWrite(store) && <div className="err">Your account is read-only until you choose a plan. Nothing has been deleted.</div>}
      {sp.success && <div className="warn">Thanks! Your subscription is being activated. This page updates within a minute.</div>}
      {sp.error === "not-configured" && <div className="warn">Online billing isn&apos;t switched on yet for this site. The site owner needs to add Stripe keys.</div>}
      {sp.error === "price" && <div className="warn">We couldn&apos;t set up that plan in Stripe. Please try again in a minute or contact support.</div>}
      {sp.error === "portal" && <div className="warn">The billing portal isn&apos;t available right now. Please try again in a minute.</div>}
      <div className="card row">
        <div>
          <b>Status:</b> {status}
          {store.subStatus === "TRIALING" && !trialOver(store) && ` until ${day(store.trialEndsAt)}`}
          <div className="small mut">
            Current plan: {current.name} (${current.price}/month) · Staff logins: {staff}
            {current.maxStaff !== null && ` of ${current.maxStaff}`}
          </div>
          {store.subStatus === "TRIALING" && !trialOver(store) && <div className="small mut">Your trial includes every feature. If you choose a plan now, you won&apos;t be charged until the trial ends.</div>}
        </div>
        <span className="sp" />
        {owner && store.stripeCustomerId && stripe && <form action={openPortal}><button>{subscribed ? "Change plan, card or cancel" : "Invoices and card"}</button></form>}
      </div>
      {!owner && <p className="mut">Only the shop owner can change the plan.</p>}
      <div className="price" style={{ marginTop: 0 }}>
        {PLANS.map((p) => {
          const isCurrent = store.plan === p.id && subscribed;
          return (
            <div key={p.id} className={"card" + (store.plan === p.id ? " pop" : "")}>
              <h2>{p.name}</h2>
              <div className="amt">${p.price}<span className="small mut">/month</span></div>
              <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              {owner && (
                <form action={startCheckout} style={{ marginTop: "auto" }}>
                  <input type="hidden" name="plan" value={p.id} />
                  <button className={store.plan === p.id ? "pri" : ""} style={{ width: "100%" }} disabled={isCurrent}>
                    {isCurrent ? "Current plan" : subscribed ? `Switch to ${p.name}` : `Choose ${p.name}`}
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
      <p className="small mut">Prices in US dollars, billed monthly. Cancel any time from &quot;Change plan, card or cancel&quot;. If a payment fails we retry the card for a few days before the account becomes read-only.</p>
    </div>
  );
}
