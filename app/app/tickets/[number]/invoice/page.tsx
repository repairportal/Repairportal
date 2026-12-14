import { Fragment } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { fmtDate, money } from "@/lib/format";
import { totals } from "@/lib/tickets";
import PrintButton from "@/components/PrintButton";

export default async function Invoice({ params }: { params: Promise<{ number: string }> }) {
  const { store } = await requireStore();
  const n = parseInt((await params).number, 10);
  const t = await prisma.ticket.findUnique({ where: { storeId_number: { storeId: store.id, number: n } }, include: { customer: true, device: true, lines: { orderBy: { createdAt: "asc" } }, payments: true } });
  if (!t) notFound();
  const tt = totals(t.lines, t.payments, store.taxBps);
  const m = (c: number) => money(c, store.currency);
  return (
    <div className="card" style={{ maxWidth: 760, background: "#fff", color: "#111" }}>
      <style>{`@media print{.nav,.top,.banner,.noprint{display:none!important}.shell{display:block}.view{padding:0}body{background:#fff}}`}</style>
      <div className="row noprint" style={{ marginBottom: 12 }}><span className="sp" /><PrintButton /></div>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div><h1 style={{ fontSize: 26 }}>{store.name}</h1><div className="small">{store.address}<br />{store.phone} {store.email}</div></div><span className="sp" />
        <div style={{ textAlign: "right" }}><h1 style={{ fontSize: 26 }}>Invoice</h1>#{t.number}<br />{fmtDate(new Date())}</div>
      </div>
      <p><b>Bill to:</b> {t.customer.name}<br />{t.customer.phone} {t.customer.email}<br /><b>Device:</b> {[t.device?.brand, t.device?.model].filter(Boolean).join(" ")} {t.device?.serial && `· SN ${t.device.serial}`}</p>
      <table><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Total</th></tr></thead>
        <tbody>{t.lines.map((l) => <tr key={l.id}><td>{l.name}</td><td className="num">{l.qty}</td><td className="num">{m(l.unitPrice)}</td><td className="num">{m(l.qty * l.unitPrice)}</td></tr>)}</tbody></table>
      <div className="tot" style={{ marginTop: 14 }}>
        <span>Subtotal</span><b>{m(tt.sub)}</b>
        {tt.tax > 0 && <><span>Sales tax {store.taxBps / 100}% on {m(tt.taxBase)}</span><b>{m(tt.tax)}</b></>}
        <span className="big">Total</span><b className="big">{m(tt.total)}</b>
        {t.payments.map((p) => <Fragment key={p.id}><span>Paid ({p.method}, {fmtDate(p.createdAt)})</span><b>-{m(p.amount)}</b></Fragment>)}
        <span className="big">Balance due</span><b className="big">{m(tt.bal)}</b>
      </div>
      <p className="small" style={{ marginTop: 24 }}>{store.invoiceTerms}</p>
      <p style={{ marginTop: 30 }}>Customer signature: ______________________________</p>
    </div>
  );
}
