import { requireStore } from "@/lib/auth";
import { PLANS } from "@/lib/plans";
import { stripe } from "@/lib/stripe";
import { openPortal, startCheckout } from "@/app/actions/billing";

export const metadata = { title: "Billing" };
const LABEL = { TRIALING: "Free trial", ACTIVE: "Active", PAST_DUE: "Payment failed", CANCELED: "Canceled" };

export default async function Billing({ searchParams }: { searchParams: Promise<{ success?: string; error?: string }> }) {
  const { store, role } = await requireStore();
  const sp = await searchParams;
  const owner = role === "OWNER";
  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      <h1>Plan and billing</h1>
      <div className="card row"><div><b>Status:</b> {LABEL[store.subStatus]}{store.subStatus === "TRIALING" && ` until ${store.trialEndsAt.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`}<div className="small mut">Current plan: {PLANS.find((p) => p.id === store.plan)?.name ?? store.plan}</div></div><span className="sp" />
        {owner && store.stripeCustomerId && stripe && <form action={openPortal}><button>Manage billing</button></form>}</div>
      {sp.success && <div className="warn">Thanks! Your subscription is being activated.</div>}
      {sp.error === "not-configured" && <div className="warn">Online billing isn't switched on yet for this site. The site owner needs to add Stripe keys.</div>}
      {sp.error === "price" && <div className="warn">That plan doesn't have a Stripe price set up yet.</div>}
      {!owner && <p className="mut">Only the shop owner can change the plan.</p>}
      <div className="price" style={{ marginTop: 0 }}>
        {PLANS.map((p) => (
          <div key={p.id} className={"card" + (store.plan === p.id ? " pop" : "")}>
            <h2>{p.name}</h2><div className="amt">${p.price}<span className="small mut">/month</span></div>
            <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            {owner && <form action={startCheckout} style={{ marginTop: "auto" }}><input type="hidden" name="plan" value={p.id} /><button className={store.plan === p.id ? "pri" : ""} style={{ width: "100%" }}>{store.subStatus === "ACTIVE" && store.plan === p.id ? "Current plan" : `Choose ${p.name}`}</button></form>}
          </div>
        ))}
      </div>
    </div>
  );
}
