import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { dateInput, fmtDateTime, money } from "@/lib/format";
import { METHODS, STATUSES, totals } from "@/lib/tickets";
import Badge, { Due } from "@/components/Badge";
import Reveal from "@/components/Reveal";
import MessageBox from "@/components/MessageBox";
import { addDiscount, addLabor, addNote, addPart, addPayment, deleteLine, deletePayment, deleteTicket, setEstimate, setStatusForm, updateLine, updateTicket } from "@/app/actions/shop";

export default async function TicketPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ new?: string }> }) {
  const { store, role } = await requireStore();
  const { number } = await params;
  const sp = await searchParams;
  const n = parseInt(number, 10);
  if (!Number.isFinite(n)) notFound();
  const t = await prisma.ticket.findUnique({
    where: { storeId_number: { storeId: store.id, number: n } },
    include: { customer: true, device: true, lines: { orderBy: { createdAt: "asc" } }, payments: { orderBy: { createdAt: "asc" } }, events: { orderBy: { createdAt: "desc" } } },
  });
  if (!t) notFound();
  const [inv, members, phoneLine] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { storeId: store.id }, orderBy: { name: "asc" } }),
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true } }),
    prisma.phoneLine.findUnique({ where: { storeId: store.id }, select: { id: true } }),
  ]);
  const tt = totals(t.lines, t.payments, store.taxBps);
  const m = (c: number) => money(c, store.currency);
  const dev = [t.device?.brand, t.device?.model].filter(Boolean).join(" ") || t.device?.type || "Device";
  const estTxt: Record<string, string> = { none: "No estimate sent yet", sent: `Estimate sent ${fmtDateTime(t.estimateAt)}, waiting on customer`, approved: `Approved ${fmtDateTime(t.estimateAt)}${t.estimateAmount != null ? " at " + m(t.estimateAmount) : ""}`, declined: `Declined ${fmtDateTime(t.estimateAt)}` };
  const first = t.customer.name.split(" ")[0] || "there";
  const templates = [
    ["Checked in", `Hi ${first}, thanks for choosing ${store.name}. Your ${dev} is checked in as ticket #${t.number}.${t.dueAt ? ` We expect it ready by ${t.dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.` : ""}`],
    ["Estimate", `Hi ${first}, we've diagnosed your ${dev} (ticket #${t.number}). The repair will be ${m(tt.total)}. Reply YES to approve${store.phone ? ` or call us at ${store.phone}` : ""}.`],
    ["Waiting parts", `Hi ${first}, quick update on your ${dev} (ticket #${t.number}): we're waiting on a part and will let you know as soon as it arrives.`],
    ["Ready", `Hi ${first}, good news! Your ${dev} is repaired and ready for pickup at ${store.name}.${tt.bal > 0 ? ` Balance due: ${m(tt.bal)}.` : ""}`],
  ];
  const H = ({ name, v }: { name: string; v: string }) => <input type="hidden" name={name} value={v} />;

  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      {sp.new && <div className="warn">Ticket #{t.number} created. Send the customer a check-in text from the box below.</div>}
      <div className="row">
        <Link href="/app/tickets" className="small">← Tickets</Link><span className="sp" />
        {tt.bal > 0 && <Link href={`/app/register?ticket=${t.number}`} className="btn sm">Pay at register</Link>}<Link href={`/app/tickets/${t.number}/invoice`} className="btn sm">Print invoice</Link>
      </div>
      <div className="row"><h1>Ticket #{t.number}</h1><Badge status={t.status} />{t.rush && <span className="rush">RUSH</span>}<span className="sp" /><span className="small mut">Checked in {fmtDateTime(t.createdAt)} · <Due dueAt={t.dueAt} status={t.status} /></span></div>
      <div className="row" style={{ gap: 8 }}>
        {STATUSES.map((s) => (
          <form key={s.key} action={setStatusForm}><H name="id" v={t.id} /><H name="status" v={s.key} />
            <button className={"sm" + (t.status === s.key ? " pri" : "")} style={t.status === s.key ? { background: s.color, borderColor: s.color } : undefined}>{s.label}</button>
          </form>
        ))}
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="row"><h3>Customer</h3><span className="sp" /><Link className="btn sm" href={`/app/customers/${t.customer.id}`}>Open</Link></div>
          <p style={{ margin: "6px 0 0" }}><b>{t.customer.name}</b><br />{t.customer.phone}{t.customer.email && <><br />{t.customer.email}</>}</p>
        </div>
        <div className="card">
          <h3>Device</h3>
          <p style={{ margin: "6px 0 0" }}><b>{dev}</b> <span className="mut">{t.device?.type}</span>
            {t.device?.serial && <><br />IMEI/serial: {t.device.serial}</>}{t.accessories && <><br />Left with: {t.accessories}</>}</p>
          {t.passcode && <p className="small" style={{ margin: "8px 0 0" }}>Passcode: <Reveal value={t.passcode} /></p>}
        </div>
      </div>

      <form action={updateTicket} className="card grid">
        <H name="id" v={t.id} />
        <h3>Problem</h3>
        {t.problems.length > 0 && <div className="chips">{t.problems.map((p) => <span key={p} className="chip" style={{ background: "var(--ink)", color: "var(--bg)" }}>{p}</span>)}</div>}
        <textarea name="issue" defaultValue={t.issue} placeholder="Customer's description" />
        {t.condition.length > 0 && <p className="small mut" style={{ margin: 0 }}>Condition at check-in: {t.condition.join(", ")}</p>}
        <div className="grid g3">
          <label>Promised by<input type="date" name="due" defaultValue={dateInput(t.dueAt)} /></label>
          <label>Technician<select name="assignee" defaultValue={t.assigneeId ?? ""}><option value="">Unassigned</option>{members.map((mm) => <option key={mm.id} value={mm.id}>{mm.user.name}</option>)}</select></label>
          <label className="row" style={{ color: "var(--ink)", alignSelf: "end", minHeight: 42 }}><input type="checkbox" name="rush" defaultChecked={t.rush} style={{ width: 20, minHeight: 20 }} /> Rush</label>
        </div>
        <div className="row"><span className="sp" /><button className="sm">Save details</button></div>
      </form>

      <div className="card">
        <div className="row"><h3>Parts and labor</h3><span className="sp" /><span className="small mut">{estTxt[t.estimateState] ?? ""}</span></div>
        {t.lines.length ? (
          <div className="scroll"><table style={{ marginTop: 8 }}><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th className="num">Total</th><th /></tr></thead><tbody>
            {t.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.name} <span className="small mut">{l.kind === "PART" ? "part" : l.kind === "LABOR" ? "labor" : ""}{store.taxBps ? (l.taxable ? " · taxed" : " · no tax") : ""}</span></td>
                <td colSpan={2}><form action={updateLine} className="row" style={{ flexWrap: "nowrap", gap: 6 }}><H name="id" v={t.id} /><H name="lineId" v={l.id} />
                  <input name="qty" type="number" min="0" defaultValue={l.qty} style={{ width: 70, minHeight: 34 }} aria-label="Quantity" />
                  <input name="price" type="number" step="0.01" defaultValue={(l.unitPrice / 100).toFixed(2)} style={{ width: 100, minHeight: 34 }} aria-label="Price" />
                  <button className="sm">Update</button></form></td>
                <td className="num">{m(l.qty * l.unitPrice)}</td>
                <td><form action={deleteLine}><H name="id" v={t.id} /><H name="lineId" v={l.id} /><button className="sm ghost danger" aria-label="Remove line">✕</button></form></td>
              </tr>
            ))}
          </tbody></table></div>
        ) : <p className="empty">No parts or labor yet.</p>}
        <div className="grid g2" style={{ marginTop: 10 }}>
          <form action={addPart} className="row" style={{ flexWrap: "nowrap" }}><H name="id" v={t.id} />
            <select name="itemId" required aria-label="Part from inventory"><option value="">Add a part from inventory…</option>{inv.map((i) => <option key={i.id} value={i.id} disabled={i.qty <= 0}>{i.name} · {m(i.price)} · {i.qty} in stock</option>)}</select>
            <button className="sm">Add</button></form>
          <form action={addLabor} className="row" style={{ flexWrap: "nowrap" }}><H name="id" v={t.id} />
            <input name="name" placeholder="Labor or other item" defaultValue="Labor" required /><input name="price" type="number" step="0.01" placeholder={(store.laborCents / 100).toFixed(2)} style={{ width: 100 }} /><button className="sm">Add</button></form>
        </div>
        <div className="tot" style={{ marginTop: 14 }}>
          <span>Subtotal</span><b>{m(tt.sub)}</b>
          {store.taxBps > 0 && <><span>Tax {store.taxBps / 100}% on {store.taxLabor ? "all items" : "parts"}</span><b>{m(tt.tax)}</b></>}
          <span className="big">Total</span><b className="big">{m(tt.total)}</b>
          <span>Paid</span><b>{m(tt.paid)}</b>
          <span className="big">Balance</span><b className="big" style={{ color: tt.bal > 0 ? "var(--acc)" : "var(--good)" }}>{m(tt.bal)}</b>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          {store.maxDiscountCents > 0 && !t.lines.some((l) => l.kind === "OTHER" && l.unitPrice < 0) && <form action={addDiscount}><H name="id" v={t.id} /><button className="sm">Apply {m(store.maxDiscountCents)} discount</button></form>}
          {[["sent", "Mark estimate sent"], ["approved", "Customer approved"], ["declined", "Customer declined"]].map(([s, l]) => <form key={s} action={setEstimate}><H name="id" v={t.id} /><H name="state" v={s} /><button className="sm">{l}</button></form>)}
        </div>
      </div>

      <div className="card">
        <h3>Payments</h3>
        {t.payments.length > 0 && <table style={{ margin: "6px 0" }}><tbody>{t.payments.map((p) => (
          <tr key={p.id}><td>{fmtDateTime(p.createdAt)}</td><td>{p.method}{p.note && ` · ${p.note}`}</td><td className="num">{m(p.amount)}</td>
            <td style={{ width: 40 }}>{canManage(role) && <form action={deletePayment}><H name="id" v={t.id} /><H name="paymentId" v={p.id} /><button className="sm ghost danger" aria-label="Remove payment">✕</button></form>}</td></tr>
        ))}</tbody></table>}
        <form action={addPayment} className="row" style={{ marginTop: 6 }}><H name="id" v={t.id} />
          <input name="amount" type="number" step="0.01" defaultValue={tt.bal > 0 ? (tt.bal / 100).toFixed(2) : ""} placeholder="Amount" style={{ maxWidth: 130 }} aria-label="Payment amount" />
          <select name="method" style={{ maxWidth: 140 }} aria-label="Method">{METHODS.map((x) => <option key={x}>{x}</option>)}</select>
          <button className="sm">Record payment</button>
          {t.status !== "DONE" && <button className="sm pri" name="close" value="1">{tt.bal > 0 ? `Take ${m(tt.bal)} and close` : "Mark picked up"}</button>}
        </form>
      </div>

      <MessageBox phone={t.customer.phone} canText={!!phoneLine} ticketId={t.id} customerId={t.customerId} templates={templates} initial={sp.new ? 0 : t.status === "READY" ? 3 : t.status === "WAITING_APPROVAL" ? 1 : t.status === "WAITING_PARTS" ? 2 : 0} />

      <div className="card">
        <h3>Notes and history</h3>
        <form action={addNote} className="row" style={{ flexWrap: "nowrap", margin: "6px 0 12px" }}><H name="id" v={t.id} /><textarea name="text" placeholder="Add a note for the team" style={{ minHeight: 44 }} required /><button className="sm">Add</button></form>
        <div className="log">{t.events.map((e) => <div key={e.id} className={e.auto ? "auto" : ""}>{e.text}<small>{e.author && `${e.author} · `}{fmtDateTime(e.createdAt)}</small></div>)}</div>
      </div>

      {canManage(role) && <form action={deleteTicket} className="row"><H name="id" v={t.id} /><span className="sp" /><button className="sm ghost danger">Delete ticket</button></form>}
    </div>
  );
}
