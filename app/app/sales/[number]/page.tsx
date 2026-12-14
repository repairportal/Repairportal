import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { fmtDateTime, money } from "@/lib/format";
import PrintButton from "@/components/PrintButton";
import { voidSale } from "@/app/actions/register";

export default async function Receipt({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ new?: string }> }) {
  const { store, role } = await requireStore();
  const n = parseInt((await params).number, 10);
  const sp = await searchParams;
  const s = await prisma.sale.findUnique({ where: { storeId_number: { storeId: store.id, number: n } }, include: { customer: true, lines: { include: { ticket: true } } } });
  if (!s) notFound();
  const m = (c: number) => money(c, store.currency);
  const text = [store.name, store.address, store.phone, "", `Receipt #${s.number}  ${fmtDateTime(s.createdAt)}`, ...s.lines.map((l) => `${l.qty > 1 ? l.qty + " x " : ""}${l.name}${l.serial ? " (SN " + l.serial + ")" : ""}  ${m(l.qty * l.unitPrice)}`), `Tax ${m(s.tax)}`, `Total ${m(s.total)}  paid by ${s.method}`, "", store.invoiceTerms].join("\n");
  return (
    <div className="grid" style={{ maxWidth: 560 }}>
      <style>{`@media print{.nav,.top,.banner,.noprint{display:none!important}.shell{display:block}.view{padding:0}body{background:#fff}.rc{border:0!important;box-shadow:none}}`}</style>
      {sp.new && <div className="warn noprint">Sale complete. Print or send the receipt.</div>}
      <div className="row noprint"><Link href="/app/register" className="btn">New sale</Link><span className="sp" />
        {s.customer?.email && <a className="btn" href={`mailto:${s.customer.email}?subject=${encodeURIComponent(`Your receipt from ${store.name}`)}&body=${encodeURIComponent(text)}`}>Email receipt</a>}
        <PrintButton /></div>
      <div className="card rc" style={{ background: "#fff", color: "#111", fontSize: 14 }}>
        <div style={{ textAlign: "center" }}><h2>{store.name}</h2><div className="small">{store.address}<br />{store.phone}</div></div>
        <p style={{ textAlign: "center", margin: "14px 0" }}><b>{s.voidedAt ? "VOIDED " : ""}Receipt / Invoice #{s.number}</b><br /><span className="small">{fmtDateTime(s.createdAt)} · {s.cashier}</span>{s.customer && <><br />{s.customer.name} {s.customer.phone}</>}</p>
        <table><tbody>{s.lines.map((l) => <tr key={l.id}><td>{l.qty > 1 && `${l.qty} × `}{l.name}{l.serial && <div className="small">IMEI/SN {l.serial}</div>}{l.ticket && <div className="small">Repair: paid in full</div>}</td><td className="num">{m(l.qty * l.unitPrice)}</td></tr>)}</tbody></table>
        <div className="tot" style={{ marginTop: 10 }}><span>Subtotal</span><b>{m(s.subtotal)}</b><span>Sales tax</span><b>{m(s.tax)}</b><span className="big">Total</span><b className="big">{m(s.total)}</b><span>Paid ({s.method})</span><b>{m(s.total)}</b></div>
        <p className="small" style={{ marginTop: 16, textAlign: "center" }}>{store.invoiceTerms}</p>
      </div>
      {canManage(role) && !s.voidedAt && <form action={voidSale} className="row noprint"><input type="hidden" name="id" value={s.id} /><span className="sp" /><button className="sm ghost danger">Void sale</button></form>}
    </div>
  );
}
