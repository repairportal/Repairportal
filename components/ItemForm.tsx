"use client";
import { useActionState } from "react";
import { saveItem } from "@/app/actions/shop";
type I = { kind: string;  supplierSku: string; autoPrice: boolean; costUpdatedAt: Date | null; id: string; name: string; sku: string; category: string; supplier: string; cost: number; price: number; qty: number; minQty: number };
const d = (c?: number) => (c != null ? (c / 100).toFixed(2) : "");
export default function ItemForm({ item }: { item?: I }) {
  const [state, action, pending] = useActionState(saveItem, undefined);
  return (
    <form action={action} className="card grid">
      {item && <input type="hidden" name="id" value={item.id} />}
      <label>Name<input name="name" required defaultValue={item?.name} placeholder="iPhone 13 screen (OLED)" /></label>
      <div className="grid g3">
        <label>Type<select name="kind" defaultValue={item?.kind ?? "part"}><option value="part">Repair part</option><option value="accessory">Accessory</option><option value="device">Device for sale</option></select></label>
        <label>SKU<input name="sku" defaultValue={item?.sku} /></label>
        <label>Category<input name="category" defaultValue={item?.category} placeholder="Screens, Batteries…" /></label>
        <label>Supplier<input name="supplier" defaultValue={item?.supplier} /></label>
        <label>Supplier part #<input name="supplierSku" defaultValue={item?.supplierSku} /></label>
        <label>Cost<input name="cost" type="number" step="0.01" min="0" defaultValue={d(item?.cost)} /></label>
        <label>Sell price<input name="price" type="number" step="0.01" min="0" defaultValue={d(item?.price)} /></label>
        <label className="row" style={{ color: "var(--ink)", alignSelf: "end", minHeight: 42 }}><input type="checkbox" name="autoPrice" defaultChecked={item?.autoPrice ?? true} style={{ width: 20, minHeight: 20 }} /> Set price from cost automatically</label>
        <label>In stock<input name="qty" type="number" step="1" defaultValue={item?.qty ?? 0} /></label>
        <label>Warn when at or below<input name="minQty" type="number" step="1" min="0" defaultValue={item?.minQty ?? 1} /></label>
      </div>
      {item?.costUpdatedAt && <p className="small mut" style={{ margin: 0 }}>Cost last updated {new Date(item.costUpdatedAt).toLocaleDateString()}</p>}
      <div className="row">{state?.error && <span className="err">{state.error}</span>}<span className="sp" /><button className="pri" disabled={pending}>Save</button></div>
    </form>
  );
}
