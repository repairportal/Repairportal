import Link from "next/link";
import { PLANS, TRIAL_DAYS } from "@/lib/plans";

const fixes = [
  ["Check in on one screen", "Customer, device, problem, passcode, condition and quote together. A walk-in is ticketed in about a minute."],
  ["One search box for everything", "Name, phone, ticket number, IMEI, serial or part. Results appear as you type."],
  ["A board that shows what's stuck", "Drag tickets between statuses. Overdue, rush and unpicked-up jobs are flagged automatically."],
  ["Estimate to invoice to payment", "It all lives on the ticket. No retyping, no separate invoice screens to hunt through."],
  ["Stock that keeps itself", "Parts added to a ticket come out of inventory, go back if removed, and warn you when they run low."],
  ["Sales tax done right", "Tax parts only and leave labor untaxed, or tax both. Set it once per store."],
];
const mods = [
  ["Phone and texting in the POS", "Calls ring at the counter with the customer's tickets on screen. Two-way texts live on the ticket.", true],
  ["AI receptionist", "When nobody can pick up, an AI agent answers, gives repair status by caller ID, takes messages and books drop-offs.", true],
  ["Reputation", "New reviews arrive with an AI-drafted reply to approve, and you're alerted the moment a customer leaves feedback.", true],
  ["Finance portal", "Link your bank securely or upload statements to see profit, expenses and a ready-to-file parts sales tax report.", true],
];

export default function Home() {
  return (
    <main>
      <section className="herowrap"><div className="site hero">
        <div>
          <h1>The repair shop software that keeps up with your counter.</h1>
          <p className="lead">Repairportal runs check-in, tickets, POS, inventory and customers in the cloud, from any computer, tablet or phone. Built by a repair shop, for repair shops.</p>
          <div className="row" style={{ marginTop: 24 }}>
            <Link href="/signup" className="btn pri" style={{ minHeight: 50, padding: "12px 22px", fontSize: 16 }}>Start your {TRIAL_DAYS}-day free trial</Link>
            <Link href="/pricing" className="btn" style={{ background: "transparent", color: "#fff", borderColor: "#33435a" }}>See pricing</Link>
          </div>
          <p className="small mut" style={{ marginTop: 12 }}>No card needed to start. Your data stays yours, with export any time.</p>
        </div>
        <div className="mock" aria-label="Preview of the Repairportal ticket board" role="img">
          <div className="bar"><i /><i className="p" /></div>
          <div className="mb">
            {[["#4f7fe0", "New", [["#1042 · Maria L.", "iPhone 13 · Screen"], ["#1045 · Walk-in", "iPad 9 · Battery"]]],
              ["#ff2e7e", "In repair", [["#1038 · James C.", "Galaxy S22 · Port"], ["#1040 · Priya N.", "MacBook Air · Keyboard"]]],
              ["#14a173", "Ready", [["#1031 · Tom B.", "iPhone 12 · Battery"]]]].map(([c, t, items]) => (
              <div className="mc" key={t as string} style={{ ["--c" as string]: c as string }}>
                <h4>{t as string}</h4>
                {(items as string[][]).map(([a, b]) => <div className="tk" key={a}><b>{a}</b><span>{b}</span></div>)}
              </div>
            ))}
          </div>
        </div>
      </div></section>

      <section className="band" id="features">
        <div className="site">
          <h2 style={{ fontSize: "clamp(26px,3.4vw,38px)" }}>Fewer clicks. Nothing forgotten.</h2>
          <p className="mut" style={{ maxWidth: 640 }}>Everything a shop does every day, rebuilt around how a busy counter actually works.</p>
          <div className="feat">{fixes.map(([h, p]) => <div key={h}><h3>{h}</h3><p className="mut" style={{ margin: 0 }}>{p}</p></div>)}</div>
        </div>
      </section>

      <section className="site sec2">
        <h2>More than a ticket system</h2>
        <p className="mut" style={{ maxWidth: 640 }}>The modules shops usually pay for separately, in the same login.</p>
        <div className="mods">{mods.map(([h, p, soon]) => (
          <div className="card" key={h as string}><div className="row" style={{ marginBottom: 8 }}><h3 style={{ fontSize: 18 }}>{h as string}</h3>{soon && <span className="soon">Coming soon</span>}</div><p className="mut" style={{ margin: 0 }}>{p as string}</p></div>
        ))}</div>
      </section>

      <section className="site sec2" style={{ paddingTop: 0 }}>
        <div className="row"><h2>Simple monthly pricing</h2><span className="sp" /><Link href="/pricing">Compare plans</Link></div>
        <div className="price">{PLANS.map((p) => (
          <div key={p.id} className={"card" + ("popular" in p && p.popular ? " pop" : "")}><h3 style={{ fontSize: 18 }}>{p.name}</h3><div className="amt">${p.price}<span className="small mut">/month</span></div><p className="mut" style={{ margin: 0 }}>{p.blurb}</p></div>
        ))}</div>
      </section>
    </main>
  );
}
