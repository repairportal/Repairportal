"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { checkIn, findCustomers } from "@/app/actions/shop";
import { CONDITION, DEVICE_TYPES, METHODS, PROBLEMS } from "@/lib/tickets";

type Dev = { id: string; type: string; brand: string; model: string; serial: string };
type Cust = { id: string; name: string; phone: string; email: string; devices: Dev[] };
const devName = (d: Dev) => [d.brand, d.model].filter(Boolean).join(" ") || d.type;

type Part = { id: string; name: string; price: number; qty: number; grade: string; gradeLabel: string };
const usd = (c: number) => "$" + (c / 100).toFixed(2);

export default function CheckInForm({ techs, due, pre, preDevice, parts, laborCents, maxDiscount }: { techs: { id: string; name: string }[]; due: string; pre: Cust | null; preDevice?: string; parts: Part[]; laborCents: number; maxDiscount: number }) {
  const [partQ, setPartQ] = useState("");
  const [model, setModel] = useState("");
  const [part, setPart] = useState<Part | null>(null);
  const [labor, setLabor] = useState("");
  const [disc, setDisc] = useState(false);
  const partHits = partQ.trim() ? parts.filter((p) => partQ.toLowerCase().split(/\s+/).every((w) => p.name.toLowerCase().includes(w))).slice(0, 8) : [];
  const laborC = labor === "" ? 0 : Math.round(parseFloat(labor) * 100) || 0;
  const quote = Math.max(0, (part?.price ?? 0) + laborC - (disc ? maxDiscount : 0));
  const choosePart = (p: Part) => { setPart(p); setPartQ(""); if (labor === "") setLabor((laborCents / 100).toFixed(2)); };
  const [state, action, pending] = useActionState(checkIn, undefined);
  const [cust, setCust] = useState<Cust | null>(pre);
  const [dev, setDev] = useState<string>(preDevice ?? (pre?.devices.at(-1)?.id || ""));
  const [q, setQ] = useState("");
  const [sugg, setSugg] = useState<Cust[]>([]);
  const [phone, setPhone] = useState("");
  const [dupe, setDupe] = useState<Cust | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    if (!q.trim()) { setSugg([]); return; }
    const t = setTimeout(() => start(async () => setSugg((await findCustomers(q)) as Cust[])), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const d = phone.replace(/\D/g, "");
    if (d.length < 7) { setDupe(null); return; }
    const t = setTimeout(() => start(async () => { const r = (await findCustomers(d)) as Cust[]; setDupe(r[0] ?? null); }), 300);
    return () => clearTimeout(t);
  }, [phone]);

  const devModel = (cust && dev ? devName(cust.devices.find((d) => d.id === dev)!) : model).toLowerCase().trim();
  const tiers = devModel.length >= 3 ? parts.filter((p) => p.grade && p.name.toLowerCase().includes(devModel)).sort((a, b) => (a.grade === "good" ? -1 : 1) - (b.grade === "good" ? -1 : 1)) : [];
  const pick = (c: Cust) => { setCust(c); setDev(c.devices.at(-1)?.id || ""); setQ(""); setSugg([]); setDupe(null); };

  return (
    <form action={action} className="card" autoComplete="off">
      <section>
        <h3 className="row" style={{ marginBottom: 10 }}><span className="step">1</span> Customer</h3>
        {cust ? (
          <div className="row card" style={{ background: "var(--card2)", padding: "10px 12px" }}>
            <input type="hidden" name="customerId" value={cust.id} />
            <div className="sp"><b>{cust.name}</b><div className="small mut">{[cust.phone, cust.email].filter(Boolean).join(" · ")}</div></div>
            <button type="button" className="sm" onClick={() => { setCust(null); setDev(""); }}>Change</button>
          </div>
        ) : (
          <>
            <label>Find an existing customer<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a phone number or name" /></label>
            {sugg.length > 0 && <div className="card" style={{ padding: 0, marginTop: 6 }}>{sugg.map((c) => (
              <button type="button" key={c.id} onClick={() => pick(c)} style={{ display: "flex", width: "100%", justifyContent: "flex-start", border: 0, borderBottom: "1px solid var(--line)", borderRadius: 0 }}>
                <b>{c.name}</b>&nbsp;<span className="small mut">{[c.phone, c.email].filter(Boolean).join(" · ")}</span>
              </button>))}</div>}
            <p className="small mut" style={{ margin: "12px 0 6px" }}>Or add a new customer</p>
            <div className="grid g3">
              <label>Name<input name="cname" /></label>
              <label>Phone<input name="cphone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
              <label>Email<input name="cemail" type="email" /></label>
            </div>
            {dupe && <div className="warn" style={{ marginTop: 10 }}>Looks like <b>{dupe.name}</b> ({dupe.phone}) is already a customer. <button type="button" className="sm" onClick={() => pick(dupe)}>Use existing</button></div>}
          </>
        )}
      </section>

      <section className="sec">
        <h3><span className="step">2</span> Device</h3>
        {cust && cust.devices.length > 0 && (
          <div className="chips" style={{ marginBottom: 10 }}>
            {cust.devices.map((d) => <button type="button" key={d.id} className={"chip" + (dev === d.id ? " pri" : "")} onClick={() => setDev(d.id)}>{devName(d)}{d.serial ? " · " + d.serial.slice(-5) : ""}</button>)}
            <button type="button" className={"chip" + (!dev ? " pri" : "")} onClick={() => setDev("")}>+ New device</button>
          </div>
        )}
        <input type="hidden" name="deviceId" value={cust ? dev : ""} />
        {(!cust || !dev) && (
          <div className="grid g3">
            <label>Type<select name="dtype">{DEVICE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label>Brand<input name="dbrand" placeholder="Apple, Samsung…" /></label>
            <label>Model<input name="dmodel" value={model} onChange={(e) => setModel(e.target.value)} placeholder="iPhone 13, Galaxy S22…" /></label>
            <label>IMEI / serial<input name="dserial" /></label>
            <label>Color<input name="dcolor" /></label>
          </div>
        )}
      </section>

      <section className="sec">
        <h3><span className="step">3</span> Problem</h3>
        <div className="chips">{PROBLEMS.map((p) => <label key={p} className="chip"><input type="checkbox" name="problems" value={p} />{p}</label>)}</div>
        <label style={{ marginTop: 10 }}>What the customer says<textarea name="issue" placeholder="e.g. Dropped it yesterday, touch not working at the bottom" /></label>
      </section>

      <section className="sec">
        <h3><span className="step">4</span> Condition and access</h3>
        <div className="checks">{CONDITION.map((c) => <label key={c}><input type="checkbox" name="condition" value={c} /> {c}</label>)}</div>
        <div className="grid g3" style={{ marginTop: 10 }}>
          <label>Passcode or pattern<input name="passcode" placeholder="Hidden on the ticket until revealed" /></label>
          <label>Accessories left<input name="accessories" placeholder="Charger, case, SIM…" /></label>
        </div>
      </section>

      <section className="sec">
        <h3><span className="step">5</span> Quote and timing</h3>
        <input type="hidden" name="partId" value={part?.id ?? ""} />
        {part ? (
          <div className="row card" style={{ background: "var(--card2)", padding: "10px 12px", marginBottom: 10 }}>
            <div className="sp"><b>{part.name}</b><div className="small mut">{usd(part.price)} · {part.qty > 0 ? `${part.qty} in stock` : "not in stock, order it"}</div></div>
            <button type="button" className="sm" onClick={() => setPart(null)}>Change part</button>
          </div>
        ) : (
          <div style={{ marginBottom: 10 }}>
            {tiers.length > 0 && <div style={{ marginBottom: 10 }}><span className="small mut">Screen options for this device</span><div className="row" style={{ marginTop: 6 }}>{tiers.map((p) => (
              <button type="button" key={p.id} onClick={() => choosePart(p)} className="card" style={{ textAlign: "left", display: "block", minWidth: 220, borderColor: p.grade === "best" ? "var(--acc)" : undefined }}>
                <b>{p.gradeLabel}</b><div className="small mut">{p.name}</div><div style={{ fontWeight: 600, marginTop: 4 }}>{usd(p.price + laborCents)} <span className="small mut">with labor</span></div></button>))}</div></div>}
            <label>Repair part (price fills in automatically)<input type="search" value={partQ} onChange={(e) => setPartQ(e.target.value)} placeholder="e.g. iPhone 13 screen" /></label>
            {partHits.length > 0 && <div className="card" style={{ padding: 0, marginTop: 6 }}>{partHits.map((p) => (
              <button type="button" key={p.id} onClick={() => choosePart(p)} style={{ display: "flex", width: "100%", justifyContent: "space-between", border: 0, borderBottom: "1px solid var(--line)", borderRadius: 0 }}>
                <span>{p.name}{p.gradeLabel && <span className="small mut"> · {p.gradeLabel}</span>}</span><span className="small mut">{usd(p.price)} · {p.qty} in stock</span></button>))}</div>}
            {partQ.trim() && !partHits.length && <p className="small mut">No matching part. Add it in Inventory or import your supplier's price list.</p>}
          </div>
        )}
        <div className="grid g3">
          <label>Labor<input name="labor" type="number" step="0.01" min="0" inputMode="decimal" value={labor} onChange={(e) => setLabor(e.target.value)} placeholder={(laborCents / 100).toFixed(2)} /></label>
          <label className="row" style={{ color: "var(--ink)", alignSelf: "end", minHeight: 42 }}><input type="checkbox" name="discount" checked={disc} onChange={(e) => setDisc(e.target.checked)} style={{ width: 20, minHeight: 20, accentColor: "var(--acc)" }} /> Apply {usd(maxDiscount)} discount</label>
          <div style={{ alignSelf: "end" }}><span className="small mut">Repair quote before tax</span><div style={{ font: "500 26px 'Space Grotesk'" }}>{usd(quote)}</div></div>
          <label>Deposit taken<input name="deposit" type="number" step="0.01" min="0" inputMode="decimal" placeholder="0.00" /></label>
          <label>Deposit method<select name="depositMethod">{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label>Promised by<input name="due" type="date" defaultValue={due} /></label>
          <label>Technician<select name="assignee"><option value="">Unassigned</option>{techs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label className="row" style={{ color: "var(--ink)", alignSelf: "end", minHeight: 42 }}><input type="checkbox" name="rush" style={{ width: 20, minHeight: 20, accentColor: "var(--acc)" }} /> Rush job</label>
        </div>
      </section>

      <div className="row sec">
        {state?.error && <span className="err" role="alert">{state.error}</span>}
        <span className="sp" />
        <button className="pri" disabled={pending} style={{ minWidth: 180 }}>{pending ? "Checking in…" : "Check in"}</button>
      </div>
    </form>
  );
}
