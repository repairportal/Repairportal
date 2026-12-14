import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { money, fmtDate } from "@/lib/format";
import { STATUSES, isLate, totals } from "@/lib/tickets";
import Badge from "@/components/Badge";

const DAY = 864e5;
const sod = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { store } = await requireStore();
  const { welcome } = await searchParams;
  const now = Date.now();
  const [open, pays, low] = await Promise.all([
    prisma.ticket.findMany({ where: { storeId: store.id, status: { not: "DONE" } }, include: { customer: true, device: true, lines: true, payments: true } }),
    prisma.payment.findMany({ where: { storeId: store.id, createdAt: { gte: new Date(sod(now) - 13 * DAY) } } }),
    prisma.$queryRaw<{ id: string; name: string; qty: number }[]>`SELECT id, name, qty FROM "InventoryItem" WHERE "storeId" = ${store.id} AND "minQty" > 0 AND qty <= "minQty" ORDER BY qty ASC LIMIT 8`,
  ]);
  const sum = (a: { amount: number }[]) => a.reduce((s, p) => s + p.amount, 0);
  const today = sum(pays.filter((p) => p.createdAt.getTime() >= sod(now)));
  const week = sum(pays.filter((p) => p.createdAt.getTime() >= sod(now) - 6 * DAY));
  const owed = open.reduce((s, t) => s + Math.max(0, totals(t.lines, t.payments, store.taxBps).bal), 0);
  const late = open.filter(isLate);
  const attn: [(typeof open)[number], string][] = open.flatMap((t): [(typeof open)[number], string][] => {
    const age = now - t.updatedAt.getTime();
    if (isLate(t)) return [[t, `Overdue since ${fmtDate(t.dueAt)}`]];
    if (t.status === "WAITING_APPROVAL" && age > DAY) return [[t, "Waiting on customer approval"]];
    if (t.status === "READY" && age > 3 * DAY) return [[t, "Ready but not picked up"]];
    if (t.rush && t.status !== "READY") return [[t, "Rush job"]];
    return [];
  });
  const days = [...Array(14)].map((_, i) => { const s = sod(now) - (13 - i) * DAY; return { s, v: sum(pays.filter((p) => p.createdAt.getTime() >= s && p.createdAt.getTime() < s + DAY)) }; });
  const mx = Math.max(1, ...days.map((d) => d.v));
  const counts = STATUSES.filter((s) => s.key !== "DONE").map((s) => ({ ...s, n: open.filter((t) => t.status === s.key).length }));

  return (
    <>
      <h1>{open.length} open repair{open.length === 1 ? "" : "s"}{late.length > 0 && <span style={{ color: "var(--bad)" }}>, {late.length} overdue</span>}</h1>
      {welcome && (
        <div className="card" style={{ margin: "14px 0" }}>
          <h2>Welcome to Repairportal</h2>
          <p>Your shop is set up. Add your tax rate and team in Settings, add the parts you stock in Inventory, then check in your first repair.</p>
          <div className="row"><Link className="btn pri" href="/app/check-in">Check in a repair</Link><Link className="btn" href="/app/settings">Settings</Link><Link className="btn" href="/app/inventory/new">Add a part</Link></div>
        </div>
      )}
      <div className="pipe" role="img" aria-label="Open tickets by status">
        {counts.filter((c) => c.n).map((c) => <Link key={c.key} href="/app/tickets" style={{ ["--c" as string]: c.color, flex: c.n }} title={`${c.label}: ${c.n}`}>{c.n}</Link>)}
        {!open.length && <span className="empty" style={{ margin: "auto" }}>No open tickets</span>}
      </div>
      <div className="row small">{counts.map((c) => <span key={c.key}><Badge status={c.key} /> {c.n}</span>)}</div>
      <div className="kpis" style={{ margin: "18px 0" }}>
        <div className="kpi hot"><span>Taken today</span><b>{money(today, store.currency)}</b></div>
        <div className="kpi"><span>Last 7 days</span><b>{money(week, store.currency)}</b></div>
        <div className="kpi"><span>Ready for pickup</span><b>{counts.find((c) => c.key === "READY")?.n ?? 0}</b></div>
        <div className="kpi"><span>Owed on open tickets</span><b>{money(owed, store.currency)}</b></div>
      </div>
      <div className="grid g2">
        <div className="card"><h2>Needs attention</h2>
          {attn.length ? attn.slice(0, 12).map(([t, why]) => (
            <Link key={t.id} href={`/app/tickets/${t.number}`} className="tc">
              <div className="row"><span className="no">#{t.number}</span><span className="sp" /><Badge status={t.status} /></div>
              <p className="nm">{t.customer.name} · <span className="small">{[t.device?.brand, t.device?.model].filter(Boolean).join(" ")}</span></p>
              <span className="is" style={{ color: why.startsWith("Overdue") ? "var(--bad)" : undefined }}>{why}</span>
            </Link>
          )) : <p className="empty">Nothing is overdue or stuck.</p>}
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card"><h2>Payments, last 14 days</h2>
            <div className="cols">{days.map((d) => <div key={d.s} title={`${fmtDate(new Date(d.s))}: ${money(d.v, store.currency)}`}><i style={{ height: `${(d.v / mx) * 100}%` }} />{new Date(d.s).getDate()}</div>)}</div>
          </div>
          <div className="card"><div className="row"><h2>Low stock</h2><span className="sp" /><Link href="/app/inventory" className="small">Inventory</Link></div>
            {low.length ? <table><tbody>{low.map((i) => <tr key={i.id}><td><Link href={`/app/inventory/${i.id}`}>{i.name}</Link></td><td className="num danger">{i.qty} left</td></tr>)}</tbody></table> : <p className="empty">All parts are above their minimum.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
