import Link from "next/link";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";

export const metadata = { title: "Pricing" };

export default function Pricing() {
  return (
    <main className="site sec2" style={{ paddingTop: 30 }}>
      <h1>Pricing</h1>
      <p className="mut" style={{ maxWidth: 620 }}>Every plan starts with a {TRIAL_DAYS}-day free trial. Cancel any time, and export your data whenever you like.</p>
      <div className="price">
        {PLANS.map((p) => (
          <div key={p.id} className={"card" + ("popular" in p && p.popular ? " pop" : "")}>
            <div className="row"><h2>{p.name}</h2>{"popular" in p && p.popular && <span className="soon">Most popular</span>}</div>
            <div className="amt">${p.price}<span className="small mut">/month</span></div>
            <p className="mut" style={{ margin: 0 }}>{p.blurb}</p>
            <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <Link href={`/signup?plan=${p.id}`} className={"btn" + ("popular" in p && p.popular ? " pri" : "")} style={{ marginTop: "auto" }}>Start free trial</Link>
          </div>
        ))}
      </div>
      <p className="small mut" style={{ marginTop: 20 }}>Texting, calling and AI receptionist usage may carry per-message or per-minute charges once those modules launch.</p>
    </main>
  );
}
