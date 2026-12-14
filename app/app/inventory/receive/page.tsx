import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { fmtDateTime, money } from "@/lib/format";
import ReceiveForm from "@/components/ReceiveForm";

export const metadata = { title: "Receive stock" };

export default async function Receive() {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const recent = await prisma.purchaseInvoice.findMany({ where: { storeId: store.id }, include: { _count: { select: { lines: true } } }, orderBy: { createdAt: "desc" }, take: 20 });
  return (
    <div className="grid" style={{ maxWidth: 900 }}>
      <h1>Receive stock from a supplier invoice</h1>
      <p className="mut" style={{ margin: 0 }}>Upload the invoice your supplier sends with the order. Quantities are added to stock, costs are updated, and parts priced automatically get their new price.</p>
      <ReceiveForm />
      <div className="card"><h2>Recent purchase invoices</h2>
        {recent.length ? <table><thead><tr><th>Date</th><th>Supplier</th><th>Invoice #</th><th>Lines</th><th className="num">Total</th></tr></thead><tbody>{recent.map((r) => <tr key={r.id}><td>{fmtDateTime(r.createdAt)}</td><td>{r.supplier}</td><td>{r.reference}</td><td>{r._count.lines}</td><td className="num">{money(r.total, store.currency)}</td></tr>)}</tbody></table> : <p className="empty">None yet.</p>}
      </div>
    </div>
  );
}
