import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { fmtDateTime, money } from "@/lib/format";

export const metadata = { title: "Invoices" };

export default async function Sales() {
  const { store } = await requireStore();
  const sales = await prisma.sale.findMany({ where: { storeId: store.id }, include: { customer: true, lines: true }, orderBy: { number: "desc" }, take: 200 });
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}><h1>Invoices and receipts</h1><span className="sp" /><Link href="/app/register" className="btn pri">Open register</Link></div>
      {sales.length ? <div className="card scroll" style={{ padding: "4px 8px" }}><table><thead><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Items</th><th>Method</th><th className="num">Total</th></tr></thead>
        <tbody>{sales.map((s) => <tr key={s.id}><td><Link className="rowlink" href={`/app/sales/${s.number}`}>#{s.number}</Link>{s.voidedAt && <span className="small danger"> void</span>}</td><td>{fmtDateTime(s.createdAt)}</td><td>{s.customer?.name ?? "Walk-in"}</td><td className="small">{s.lines.map((l) => l.name).join(", ").slice(0, 70)}</td><td>{s.method}</td><td className="num">{money(s.total, store.currency)}</td></tr>)}</tbody></table></div>
        : <p className="empty">No sales yet. Ring one up in the register.</p>}
    </>
  );
}
