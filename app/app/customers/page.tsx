import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { digits } from "@/lib/format";

export const metadata = { title: "Customers" };

export default async function Customers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { store } = await requireStore();
  const q = ((await searchParams).q ?? "").trim();
  const d = digits(q);
  const list = await prisma.customer.findMany({
    where: { storeId: store.id, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, ...(d.length >= 3 ? [{ phoneDigits: { contains: d } }] : [])] } : {}) },
    include: { _count: { select: { tickets: true } } }, orderBy: { name: "asc" }, take: 300,
  });
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}><h1>Customers</h1><span className="sp" /><Link href="/app/customers/new" className="btn pri">+ New customer</Link></div>
      <form style={{ marginBottom: 14, maxWidth: 360 }}><input name="q" type="search" defaultValue={q} placeholder="Search name, phone or email" /></form>
      {list.length ? <div className="card scroll" style={{ padding: "4px 8px" }}><table><thead><tr><th>Name</th><th>Phone</th><th>Email</th><th className="num">Tickets</th></tr></thead>
        <tbody>{list.map((c) => <tr key={c.id}><td><Link className="rowlink" href={`/app/customers/${c.id}`}>{c.name}</Link></td><td>{c.phone}</td><td>{c.email}</td><td className="num">{c._count.tickets}</td></tr>)}</tbody></table></div>
        : <p className="empty">{q ? "No customers match." : "No customers yet. They're added automatically when you check in a repair."}</p>}
    </>
  );
}
