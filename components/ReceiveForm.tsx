"use client";
import { useActionState } from "react";
import { receiveInvoice } from "@/app/actions/shop";
export default function ReceiveForm() {
  const [state, action, pending] = useActionState(receiveInvoice, undefined);
  return (
    <form action={action} className="card grid">
      <div className="grid g3">
        <label>Supplier<input name="supplier" list="sup2" required placeholder="MobileSentrix" /><datalist id="sup2"><option value="MobileSentrix" /><option value="PhoneLCDParts" /><option value="Cell Phone Parts Express" /></datalist></label>
        <label>Supplier invoice #<input name="reference" /></label>
        <label>Invoice file (CSV)<input name="file" type="file" accept=".csv,.txt,text/csv" /></label>
      </div>
      <label>Or paste the invoice lines<textarea name="text" style={{ minHeight: 120 }} placeholder={"sku,description,qty,unit price\nIP13-INCELL,iPhone 13 Screen (Incell),3,38.50"} /></label>
      <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>{pending ? "Receiving…" : "Receive into stock"}</button></div>
    </form>
  );
}
