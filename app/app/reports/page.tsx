import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { money } from "@/lib/format";
import { totals } from "@/lib/tickets";

export const metadata = { title: "Reports" };
const RANGES = [["7", "7 days"], ["30", "30 days"], ["month", "This month"], ["year", "This year"]] as const;

function Bars({ data, fmt }: { data: Record<string, number>; fmt: (n: number) => string }) {
  const e = Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const mx = Math.max(1, ...e.map((x) => x[1]));
  if (!e.length) return <p className="empty">No data in this period.</p>;
  return <div className="grid" style={{ gap: 6 }}>{e.map(([k, v]) => <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(80px,150px) minmax(0,1fr) auto", gap: 10, alignItems: "center", fontSize: 13 }}><span>{k}</span><i style={{ height: 14, borderRadius: 4, background: "var(--acc)", width: `${(v / mx) * 100}%` }} /><b>{fmt(v)}</b></div>)}</div>;
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { store } = await requireStore();
  const r = (await searchParams).r ?? "30";
  const now = new Date();
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const from = r === "7" ? new Date(start.getTime() - 6 * 864e5) : r === "month" ? new Date(now.getFullYear(), now.getMonth(), 1) : r === "year" ? new Date(now.getFullYear(), 0, 1) : new Date(start.getTime() - 29 * 864e5);
  const [pays, created, closed] = await Promise.all([
    prisma.payment.findMany({ where: { storeId: store.id, createdAt: { gte: from } } }),
    prisma.ticket.count({ where: { storeId: store.id, createdAt: { gte: from } } }),
    prisma.ticket.findMany({ where: { storeId: store.id, closedAt: { gte: from } }, include: { lines: true, payments: true, assignee: { include: { user: true } } } }),
  ]);
  const m = (v: number) => money(v, store.currency);
  const rev = pays.reduce((s, p) => s + p.amount, 0);
  let tax = 0, taxBase = 0, partsRev = 0, partsCost = 0, laborRev = 0;
  const byMethod: Record<string, number> = {}, byProblem: Record<string, number> = {}, byTech: Record<string, number> = {}, parts: Record<string, number> = {};
  for (const p of pays) byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amount;
  for (const t of closed) {
    const tt = totals(t.lines, t.payments, store.taxBps); tax += tt.tax; taxBase += tt.taxBase;
    for (const l of t.lines) { if (l.kind === "PART") { partsRev += l.qty * l.unitPrice; partsCost += l.qty * l.unitCost; parts[l.name] = (parts[l.name] ?? 0) + l.qty; } else laborRev += l.qty * l.unitPrice; }
    for (const p of t.problems) byProblem[p] = (byProblem[p] ?? 0) + 1;
    const k = t.assignee?.user.name ?? "Unassigned"; byTech[k] = (byTech[k] ?? 0) + 1;
  }
  const turn = closed.length ? closed.reduce((s, t) => s + (t.closedAt!.getTime() - t.createdAt.getTime()), 0) / closed.length / 864e5 : 0;
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}><h1>{m(rev)} taken</h1><span className="sp" /><div className="tabs">{RANGES.map(([k, l]) => <Link key={k} href={`?r=${k}`} className={r === k ? "on" : ""}>{l}</Link>)}</div></div>
      <div className="kpis" style={{ marginBottom: 14 }}>
        <div className="kpi hot"><span>Payments taken</span><b>{m(rev)}</b></div>
        <div className="kpi"><span>Tickets opened</span><b>{created}</b></div>
        <div className="kpi"><span>Repairs completed</span><b>{closed.length}</b></div>
        <div className="kpi"><span>Average turnaround</span><b>{turn ? turn.toFixed(1) + " days" : "–"}</b></div>
        <div className="kpi"><span>Parts profit</span><b>{m(partsRev - partsCost)}</b></div>
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <h2>Sales tax on completed repairs</h2>
        <p className="mut small" style={{ marginTop: 0 }}>{store.taxLabor ? "Your store taxes parts and labor." : "Your store taxes parts only. Labor is not taxed."} Confirm the rules for your state with your accountant.</p>
        <div className="kpis"><div className="kpi"><span>Taxable sales (parts{store.taxLabor ? " and labor" : ""})</span><b>{m(taxBase)}</b></div><div className="kpi"><span>Non-taxable labor</span><b>{m(store.taxLabor ? 0 : laborRev)}</b></div><div className="kpi hot"><span>Tax collected</span><b>{m(tax)}</b></div></div>
      </div>
      <div className="grid g2">
        <div className="card"><h2>Payments by method</h2><Bars data={byMethod} fmt={m} /></div>
        <div className="card"><h2>Most common repairs</h2><Bars data={byProblem} fmt={String} /></div>
        <div className="card"><h2>Completed by technician</h2><Bars data={byTech} fmt={String} /></div>
        <div className="card"><h2>Parts used</h2><Bars data={parts} fmt={String} /></div>
      </div>
    </>
  );
}
