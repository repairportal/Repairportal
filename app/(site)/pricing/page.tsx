import Link from "next/link";
import { PLANS, TRIAL_DAYS, type Feature } from "@/lib/plans";

export const metadata = { title: "Pricing" };

const ROWS: { label: string; value: (p: (typeof PLANS)[number]) => string }[] = [
  { label: "Monthly price", value: (p) => `$${p.price}` },
  { label: "Locations", value: (p) => String(p.maxLocations) },
  { label: "Staff logins", value: (p) => (p.maxStaff === null ? "Unlimited" : `Up to ${p.maxStaff}`) },
  ...(
    [
      ["core", "Tickets, check-in, register, invoices, inventory, supplier price lists, reports"],
      ["phone", "Texting and calls in the POS, AI receptionist"],
      ["reviews", "AI review replies and owner alerts"],
      ["finance", "Finance portal, payroll, time clock, sales tax reports"],
    ] as [Feature, string][]
  ).map(([f, label]) => ({ label, value: (p: (typeof PLANS)[number]) => (p.modules.includes(f) ? "✓" : "–") })),
];

const FAQ = [
  ["Do I need a card for the free trial?", `No. You get ${TRIAL_DAYS} days with every feature switched on. Add a card only when you choose a plan.`],
  ["What happens when the trial ends?", "If you haven't chosen a plan, your account becomes read-only. Nothing is deleted, and you can pick a plan any time to keep working."],
  ["Can I change plans later?", "Yes. Upgrade or downgrade from Settings → Plan and billing. Stripe prorates the difference automatically."],
  ["How do I cancel?", "From Settings → Plan and billing, tap \"Change plan, card or cancel\". You keep access until the end of the month you paid for."],
];

export default function Pricing() {
  return (
    <main className="site sec2" style={{ paddingTop: 30 }}>
      <h1>Pricing</h1>
      <p className="mut" style={{ maxWidth: 620 }}>Every plan starts with a {TRIAL_DAYS}-day free trial with every feature included. No card needed to start. Cancel any time, and export your data whenever you like.</p>
      <div className="price">
        {PLANS.map((p) => (
          <div key={p.id} className={"card" + (p.popular ? " pop" : "")}>
            <div className="row"><h2>{p.name}</h2>{p.popular && <span className="soon">Most popular</span>}</div>
            <div className="amt">${p.price}<span className="small mut">/month</span></div>
            <p className="mut" style={{ margin: 0 }}>{p.blurb}</p>
            <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            <Link href={`/signup?plan=${p.id}`} className={"btn" + (p.popular ? " pri" : "")} style={{ marginTop: "auto" }}>Start free trial</Link>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: 40 }}>Compare plans</h2>
      <div className="card" style={{ overflowX: "auto" }}>
        <table>
          <thead><tr><th /> {PLANS.map((p) => <th key={p.id}>{p.name}</th>)}</tr></thead>
          <tbody>{ROWS.map((r) => <tr key={r.label}><td>{r.label}</td>{PLANS.map((p) => <td key={p.id}>{r.value(p)}</td>)}</tr>)}</tbody>
        </table>
      </div>

      <h2 style={{ marginTop: 40 }}>Questions</h2>
      <div className="grid g2">
        {FAQ.map(([q, a]) => <div key={q} className="card"><b>{q}</b><p className="mut" style={{ marginBottom: 0 }}>{a}</p></div>)}
      </div>
      <p className="small mut" style={{ marginTop: 20 }}>Prices in US dollars, billed monthly. Texting, calling and AI receptionist usage may carry per-message or per-minute charges once those modules launch.</p>
    </main>
  );
}
