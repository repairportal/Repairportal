"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { checkout, searchRegister } from "@/app/actions/register";
import { METHODS } from "@/lib/tickets";

type Item = { id: string; name: string; price: number; qty: number; kind: string };
type Tk = { id: string; number: number; customer: string; customerId: string; device: string; status: string; bal: number };
type Line = Item & { n: number; serial: string };

export default function Register({ taxBps, currency, quick, ready, pre }: { taxBps: number; currency: string; quick: Item[]; ready: Tk[]; pre: Tk | null }) {
  const router = useRouter();
  const m = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(c / 100);
  const [lines, setLines] = useState<Line[]>([]);
  const [tks, setTks] = useState<Tk[]>(pre ? [pre] : []);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<{ items: Item[]; tickets: Tk[] }>({ items: [], tickets: [] });
  const [method, setMethod] = useState("Card");
  const [close, setClose] = useState(true);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!q.trim()) { setRes({ items: [], tickets: [] }); return; }
    const t = setTimeout(() => start(async () => setRes(await searchRegister(q))), 200);
    return () => clearTimeout(t);
  }, [q]);

  const addItem = (i: Item) => { setLines((L) => L.some((l) => l.id === i.id) ? L.map((l) => (l.id === i.id ? { ...l, n: l.n + 1 } : l)) : [...L, { ...i, n: 1, serial: "" }]); setQ(""); };
  const addTicket = (t: Tk) => { setTks((T) => (T.some((x) => x.id === t.id) ? T : [...T, t])); setQ(""); };
  const goods = lines.reduce((s, l) => s + l.n * l.price, 0);
  const tax = Math.round((goods * taxBps) / 10000);
  const tsum = tks.reduce((s, t) => s + Math.max(0, t.bal), 0);
  const total = goods + tax + tsum;

  const pay = () => start(async () => {
    setErr("");
    const r = await checkout({ method, closeTickets: close, customerId: tks[0]?.customerId ?? null, items: lines.map((l) => ({ id: l.id, qty: l.n, serial: l.serial || undefined })), tickets: tks.map((t) => t.id) });
    if (r.error) setErr(r.error); else router.push(`/app/sales/${r.number}?new=1`);
  });

  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="grid">
        <div className="card">
          <label>Scan or search a product, or type a ticket number<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Charger, case, iPhone 12 128GB, #1004…" autoFocus /></label>
          {(res.items.length > 0 || res.tickets.length > 0) && (
            <div className="card" style={{ padding: 0, marginTop: 6 }}>
              {res.tickets.map((t) => <button type="button" key={t.id} onClick={() => addTicket(t)} style={{ display: "flex", width: "100%", justifyContent: "space-between", border: 0, borderBottom: "1px solid var(--line)", borderRadius: 0 }}><span>Ticket #{t.number} · {t.customer} · {t.device}</span><b>{t.bal > 0 ? m(t.bal) + " due" : "paid"}</b></button>)}
              {res.items.map((i) => <button type="button" key={i.id} onClick={() => addItem(i)} disabled={i.qty <= 0} style={{ display: "flex", width: "100%", justifyContent: "space-between", border: 0, borderBottom: "1px solid var(--line)", borderRadius: 0 }}><span>{i.name} <span className="small mut">{i.kind}</span></span><span>{m(i.price)} · {i.qty} in stock</span></button>)}
            </div>
          )}
        </div>
        {ready.length > 0 && <div className="card"><h3>Ready for pickup</h3><div className="chips" style={{ marginTop: 8 }}>{ready.map((t) => <button type="button" key={t.id} className="chip" onClick={() => addTicket(t)}>#{t.number} {t.customer} · {m(t.bal)}</button>)}</div></div>}
        {quick.length > 0 && <div className="card"><h3>Accessories and devices</h3><div className="chips" style={{ marginTop: 8 }}>{quick.map((i) => <button type="button" key={i.id} className="chip" onClick={() => addItem(i)}>{i.name} · {m(i.price)}</button>)}</div></div>}
      </div>

      <div className="card" style={{ position: "sticky", top: 80 }}>
        <h2>Sale</h2>
        {!lines.length && !tks.length && <p className="empty">Add products or a repair ticket.</p>}
        <table><tbody>
          {tks.map((t) => <tr key={t.id}><td><b>Repair ticket #{t.number}</b><div className="small mut">{t.customer} · {t.device}</div></td><td /><td className="num">{m(Math.max(0, t.bal))}</td><td><button className="sm ghost danger" onClick={() => setTks(tks.filter((x) => x.id !== t.id))} aria-label="Remove">✕</button></td></tr>)}
          {lines.map((l) => (
            <tr key={l.id}>
              <td><b>{l.name}</b>{l.kind === "device" && <input placeholder="IMEI / serial sold" value={l.serial} onChange={(e) => setLines(lines.map((x) => (x.id === l.id ? { ...x, serial: e.target.value } : x)))} style={{ minHeight: 32, marginTop: 4, fontSize: 14 }} />}</td>
              <td style={{ width: 70 }}><input type="number" min={1} value={l.n} onChange={(e) => setLines(lines.map((x) => (x.id === l.id ? { ...x, n: Math.max(1, parseInt(e.target.value) || 1) } : x)))} style={{ minHeight: 34 }} aria-label="Quantity" /></td>
              <td className="num">{m(l.n * l.price)}</td>
              <td><button className="sm ghost danger" onClick={() => setLines(lines.filter((x) => x.id !== l.id))} aria-label="Remove">✕</button></td>
            </tr>
          ))}
        </tbody></table>
        <div className="tot" style={{ marginTop: 12 }}>
          {goods > 0 && <><span>Products</span><b>{m(goods)}</b><span>Sales tax {taxBps / 100}%</span><b>{m(tax)}</b></>}
          {tsum > 0 && <><span>Repair balances</span><b>{m(tsum)}</b></>}
          <span className="big">Total</span><b className="big">{m(total)}</b>
        </div>
        <div className="grid" style={{ marginTop: 14 }}>
          <div className="chips">{METHODS.map((x) => <button type="button" key={x} className={"chip" + (method === x ? " pri" : "")} onClick={() => setMethod(x)}>{x}</button>)}</div>
          {tks.length > 0 && <label className="row" style={{ color: "var(--ink)" }}><input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} style={{ width: 20, minHeight: 20 }} /> Mark repair tickets as picked up</label>}
          {err && <p className="err">{err}</p>}
          <button className="pri" disabled={pending || (!lines.length && !tks.length)} onClick={pay} style={{ minHeight: 52, fontSize: 17 }}>{pending ? "Processing…" : `Take ${m(total)} · ${method}`}</button>
        </div>
      </div>
    </div>
  );
}
