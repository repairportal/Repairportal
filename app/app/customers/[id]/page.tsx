import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { fmtDate, money } from "@/lib/format";
import { totals } from "@/lib/tickets";
import Badge from "@/components/Badge";
import CustomerForm from "@/components/CustomerForm";
import PhoneCustomerCard from "@/components/PhoneCustomerCard";
import { deleteCustomer } from "@/app/actions/shop";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { store, role } = await requireStore();
  const { id } = await params;
  const { error } = await searchParams;
  if (id === "new") return <div style={{ maxWidth: 760 }}><h1 style={{ marginBottom: 14 }}>New customer</h1><CustomerForm /></div>;
  const c = await prisma.customer.findFirst({ where: { id, storeId: store.id }, include: { devices: true, tickets: { include: { lines: true, payments: true, device: true }, orderBy: { number: "desc" } } } });
  if (!c) notFound();
  const tots = c.tickets.map((t) => totals(t.lines, t.payments, store.taxBps));
  const spent = tots.reduce((s, x) => s + x.paid, 0), owed = tots.reduce((s, x) => s + Math.max(0, x.bal), 0);
  const m = (v: number) => money(v, store.currency);
  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      <div className="row"><h1>{c.name}</h1><span className="sp" /><span className="small mut">Customer since {fmtDate(c.createdAt)}</span></div>
      {error === "has-tickets" && <p className="err">This customer has tickets, so they can't be deleted.</p>}
      <div className="kpis"><div className="kpi"><span>Tickets</span><b>{c.tickets.length}</b></div><div className="kpi"><span>Total spent</span><b>{m(spent)}</b></div><div className={"kpi" + (owed ? " hot" : "")}><span>Owes</span><b>{m(owed)}</b></div></div>
      <CustomerForm c={c} />
      <PhoneCustomerCard storeId={store.id} customer={c} />
      <div className="card"><div className="row"><h3>Devices</h3><span className="sp" /><Link className="btn sm pri" href={`/app/check-in?customer=${c.id}`}>New check-in</Link></div>
        {c.devices.length ? <table><tbody>{c.devices.map((d) => <tr key={d.id}><td><b>{[d.brand, d.model].filter(Boolean).join(" ") || d.type}</b> <span className="small mut">{d.type}</span></td><td className="small">{d.serial}</td><td style={{ width: 120 }}><Link className="btn sm" href={`/app/check-in?customer=${c.id}&device=${d.id}`}>Check in</Link></td></tr>)}</tbody></table> : <p className="empty">No devices yet.</p>}
      </div>
      <div className="card"><h3>Ticket history</h3>
        {c.tickets.length ? <table><tbody>{c.tickets.map((t, i) => <tr key={t.id}><td><Link className="rowlink" href={`/app/tickets/${t.number}`}>#{t.number}</Link></td><td>{[t.device?.brand, t.device?.model].filter(Boolean).join(" ")}<div className="small mut">{t.problems.join(", ") || t.issue}</div></td><td><Badge status={t.status} /></td><td className="num">{m(tots[i].total)}</td></tr>)}</tbody></table> : <p className="empty">No tickets yet.</p>}
      </div>
      {canManage(role) && !c.tickets.length && <form action={deleteCustomer} className="row"><input type="hidden" name="id" value={c.id} /><span className="sp" /><button className="sm ghost danger">Delete customer</button></form>}
    </div>
  );
}
