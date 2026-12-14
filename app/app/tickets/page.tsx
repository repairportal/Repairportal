import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { money } from "@/lib/format";
import { ticketSearch } from "@/lib/search";
import { totals } from "@/lib/tickets";
import Board from "@/components/Board";
import Badge, { Due } from "@/components/Badge";

export const metadata = { title: "Tickets" };

export default async function Tickets({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; done?: string }> }) {
  const { store } = await requireStore();
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "board";
  const showDone = sp.done === "1";
  const where = ticketSearch(store.id, sp.q ?? "");
  if (!showDone) where.status = { not: "DONE" };
  const tickets = await prisma.ticket.findMany({ where, include: { customer: true, device: true, lines: true, payments: true, assignee: { include: { user: true } } }, orderBy: { number: "desc" }, take: 500 });
  const rows = tickets.map((t) => {
    const tt = totals(t.lines, t.payments, store.taxBps);
    return { id: t.id, number: t.number, status: t.status, rush: t.rush, dueAt: t.dueAt?.toISOString() ?? null, customer: t.customer.name, device: [t.device?.brand, t.device?.model].filter(Boolean).join(" "), problem: t.problems.join(", ") || t.issue, tech: t.assignee?.user.name ?? "", total: tt.total, bal: tt.bal };
  });
  const qs = (o: Record<string, string>) => "?" + new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), view, ...(showDone ? { done: "1" } : {}), ...o }).toString();
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}>
        <h1>Tickets</h1><span className="sp" />
        <div className="tabs"><Link href={qs({ view: "board" })} className={view === "board" ? "on" : ""}>Board</Link><Link href={qs({ view: "list" })} className={view === "list" ? "on" : ""}>List</Link></div>
      </div>
      <form className="row" style={{ marginBottom: 14 }}>
        <input type="hidden" name="view" value={view} />
        <input name="q" type="search" defaultValue={sp.q} placeholder="Filter tickets" style={{ maxWidth: 320 }} />
        <label className="row" style={{ color: "var(--ink)", gap: 6 }}><input type="checkbox" name="done" value="1" defaultChecked={showDone} style={{ width: 18, minHeight: 18 }} /> Show done</label>
        <button className="sm">Apply</button>
      </form>
      {view === "board" ? <Board rows={rows} showDone={showDone} currency={store.currency} /> : (
        rows.length ? <div className="card scroll" style={{ padding: "4px 8px" }}><table><thead><tr><th>#</th><th>Customer</th><th>Device</th><th>Status</th><th>Due</th><th>Tech</th><th className="num">Total</th><th className="num">Balance</th></tr></thead>
          <tbody>{tickets.map((t, i) => <tr key={t.id}><td><Link className="rowlink" href={`/app/tickets/${t.number}`}>{t.number}</Link></td><td>{t.customer.name}</td><td>{rows[i].device}</td><td><Badge status={t.status} /></td><td><Due dueAt={t.dueAt} status={t.status} /></td><td>{rows[i].tech}</td><td className="num">{money(rows[i].total, store.currency)}</td><td className="num">{rows[i].bal > 0 ? money(rows[i].bal, store.currency) : <span className="mut">Paid</span>}</td></tr>)}</tbody></table></div>
          : <p className="empty">No tickets match.</p>
      )}
    </>
  );
}
