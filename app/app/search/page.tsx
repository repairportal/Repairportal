import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { digits } from "@/lib/format";
import { ticketSearch } from "@/lib/search";
import Badge from "@/components/Badge";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { store } = await requireStore();
  const q = ((await searchParams).q ?? "").trim();
  if (!q) return <p className="empty">Type something in the search box.</p>;
  const d = digits(q);
  const [tickets, customers, items] = await Promise.all([
    prisma.ticket.findMany({ where: ticketSearch(store.id, q), include: { customer: true, device: true }, orderBy: { number: "desc" }, take: 20 }),
    prisma.customer.findMany({ where: { storeId: store.id, OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, ...(d.length >= 3 ? [{ phoneDigits: { contains: d } }] : [])] }, take: 20 }),
    prisma.inventoryItem.findMany({ where: { storeId: store.id, OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }, take: 20 }),
  ]);
  return (
    <div className="grid" style={{ maxWidth: 900 }}>
      <h1>Results for “{q}”</h1>
      {!tickets.length && !customers.length && !items.length && <div className="card"><p>Nothing found.</p><Link className="btn pri" href="/app/check-in">Check in a new customer</Link></div>}
      {tickets.length > 0 && <div className="card"><h3>Tickets</h3><table><tbody>{tickets.map((t) => <tr key={t.id}><td><Link className="rowlink" href={`/app/tickets/${t.number}`}>#{t.number}</Link></td><td>{t.customer.name}</td><td>{[t.device?.brand, t.device?.model].filter(Boolean).join(" ")} <span className="small mut">{t.device?.serial}</span></td><td><Badge status={t.status} /></td></tr>)}</tbody></table></div>}
      {customers.length > 0 && <div className="card"><h3>Customers</h3><table><tbody>{customers.map((c) => <tr key={c.id}><td><Link className="rowlink" href={`/app/customers/${c.id}`}>{c.name}</Link></td><td>{c.phone}</td><td>{c.email}</td></tr>)}</tbody></table></div>}
      {items.length > 0 && <div className="card"><h3>Inventory</h3><table><tbody>{items.map((i) => <tr key={i.id}><td><Link className="rowlink" href={`/app/inventory/${i.id}`}>{i.name}</Link></td><td>{i.sku}</td><td className="num">{i.qty} in stock</td></tr>)}</tbody></table></div>}
    </div>
  );
}
