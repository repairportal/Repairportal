"use client";
import { useActionState } from "react";
import { importPriceList } from "@/app/actions/shop";
export default function PriceImport() {
  const [state, action, pending] = useActionState(importPriceList, undefined);
  return (
    <form action={action} className="card grid">
      <div className="grid g3">
        <label>Supplier<input name="supplier" list="suppliers" placeholder="MobileSentrix" required /><datalist id="suppliers"><option value="MobileSentrix" /><option value="PhoneLCDParts" /><option value="Cell Phone Parts Express" /></datalist></label>
        <label>Price list file (CSV)<input name="file" type="file" accept=".csv,.txt,text/csv" /></label>
      </div>
      <label>Or paste the price list<textarea name="text" style={{ minHeight: 120 }} placeholder={"sku,name,cost\nIP13-OLED,iPhone 13 screen (OLED),62.50"} /></label>
      <label className="row" style={{ color: "var(--ink)" }}><input type="checkbox" name="addNew" style={{ width: 20, minHeight: 20 }} /> Also add parts I don't have yet (with 0 in stock)</label>
      <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>{pending ? "Updating…" : "Update prices"}</button></div>
    </form>
  );
}
