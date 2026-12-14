"use client";
import { useActionState } from "react";
import { addStaff, saveSettings } from "@/app/actions/shop";

type S = { laborCents: number; maxDiscountCents: number; partMarkupBps: number; name: string; phone: string; email: string; address: string; currency: string; taxBps: number; taxLabor: boolean; dueDays: number; nextTicketNo: number; invoiceTerms: string };
const CUR = ["USD", "CAD", "EUR", "GBP", "AUD", "MXN", "MAD", "AED"];

export function SettingsForm({ store, disabled }: { store: S; disabled: boolean }) {
  const [state, action, pending] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className="card grid">
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }} className="grid">
        <h2>Shop</h2>
        <div className="grid g3">
          <label>Shop name<input name="name" defaultValue={store.name} /></label>
          <label>Phone<input name="phone" defaultValue={store.phone} /></label>
          <label>Email<input name="email" defaultValue={store.email} /></label>
        </div>
        <label>Address<input name="address" defaultValue={store.address} /></label>
        <h2 style={{ marginTop: 8 }}>Sales tax</h2>
        <div className="grid g3">
          <label>Tax rate %<input name="taxRate" type="number" step="0.001" min="0" defaultValue={store.taxBps / 100} /></label>
          <label>Tax applies to<select name="taxLabor" defaultValue={store.taxLabor ? "all" : "parts"}><option value="parts">Parts only (labor not taxed)</option><option value="all">Parts and labor</option></select></label>
          <label>Currency<select name="currency" defaultValue={store.currency}>{CUR.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <h2 style={{ marginTop: 8 }}>Automatic repair pricing</h2>
        <p className="small mut" style={{ margin: 0 }}>Quote = part price + labor. Staff can change labor on a job for the rare exception.</p>
        <div className="grid g3">
          <label>Standard labor<input name="labor" type="number" step="0.01" min="0" defaultValue={(store.laborCents / 100).toFixed(2)} /></label>
          <label>Discount staff may give<input name="maxDiscount" type="number" step="0.01" min="0" defaultValue={(store.maxDiscountCents / 100).toFixed(2)} /></label>
          <label>Markup on supplier cost %<input name="markup" type="number" step="0.1" min="0" defaultValue={store.partMarkupBps / 100} /></label>
        </div>
        <h2 style={{ marginTop: 8 }}>Tickets and invoices</h2>
        <div className="grid g3">
          <label>Default days to promise<input name="dueDays" type="number" min="0" defaultValue={store.dueDays} /></label>
          <label>Next ticket number<input name="nextTicketNo" type="number" min="1" defaultValue={store.nextTicketNo} /></label>
        </div>
        <label>Terms printed on invoices<textarea name="invoiceTerms" defaultValue={store.invoiceTerms} /></label>
        <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>Save settings</button></div>
      </fieldset>
    </form>
  );
}

export function StaffForm() {
  const [state, action, pending] = useActionState(addStaff, undefined);
  return (
    <form action={action} className="grid sec">
      <h3>Add a team member</h3>
      <div className="grid g3">
        <label>Name<input name="name" required /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Role<select name="role"><option value="TECH">Technician</option><option value="FRONT_DESK">Front desk</option><option value="MANAGER">Manager</option></select></label>
        <label>Temporary password<input name="password" type="text" minLength={8} placeholder="Share it with them privately" /></label>
      </div>
      <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button disabled={pending}>Add to team</button></div>
    </form>
  );
}
