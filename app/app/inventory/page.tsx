import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { money } from "@/lib/format";
import { adjustStock } from "@/app/actions/shop";

export const metadata = { title: "Inventory" };

export default async function Inventory({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { store } = await requireStore();
  const q = ((await searchParams).q ?? "").trim();
  const all = await prisma.inventoryItem.findMany({ where: { storeId: store.id }, orderBy: [{ category: "asc" }, { name: "asc" }] });
  const list = q ? all.filter((i) => [i.name, i.sku, i.category].join(" ").toLowerCase().includes(q.toLowerCase())) : all;
  const value = all.reduce((s, i) => s + i.qty * i.cost, 0), low = all.filter((i) => i.minQty > 0 && i.qty <= i.minQty).length;
  const m = (v: number) => money(v, store.currency);
  return (
    <>
      <div className="row" style={{ marginBottom: 14 }}><h1>Inventory</h1><span className="sp" /><Link href="/app/inventory/receive" className="btn">Receive supplier invoice</Link><Link href="/app/inventory/prices" className="btn">Import supplier catalogue</Link><Link href="/app/inventory/new" className="btn pri">+ Add part or product</Link></div>
      <div className="kpis" style={{ marginBottom: 14 }}><div className="kpi"><span>Items</span><b>{all.length}</b></div><div className="kpi"><span>Stock value at cost</span><b>{m(value)}</b></div><div className={"kpi" + (low ? " hot" : "")}><span>At or below minimum</span><b>{low}</b></div></div>
      <form style={{ marginBottom: 14, maxWidth: 360 }}><input name="q" type="search" defaultValue={q} placeholder="Search name, SKU or category" /></form>
      {list.length ? <div className="card scroll" style={{ padding: "4px 8px" }}><table><thead><tr><th>Item</th><th>SKU</th><th>Category</th><th>In stock</th><th className="num">Cost</th><th className="num">Price</th><th className="num">Margin</th></tr></thead>
        <tbody>{list.map((i) => (
          <tr key={i.id} className={i.minQty > 0 && i.qty <= i.minQty ? "low" : ""}>
            <td><Link className="rowlink" href={`/app/inventory/${i.id}`}>{i.name}</Link>{i.gradeLabel && <div className="small" style={{ color: i.grade === "best" ? "var(--acc)" : "var(--mut)" }}>{i.gradeLabel}</div>}</td><td>{i.sku}</td><td>{i.category}<div className="small mut">{i.kind === "part" ? "" : i.kind}</div></td>
            <td><div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
              <form action={adjustStock}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="d" value="-1" /><button className="sm" aria-label="Remove one">−</button></form>
              <b>{i.qty}</b>
              <form action={adjustStock}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="d" value="1" /><button className="sm" aria-label="Add one">+</button></form>
              {i.minQty > 0 && i.qty <= i.minQty && <span className="small danger">low</span>}</div></td>
            <td className="num">{m(i.cost)}</td><td className="num">{m(i.price)}</td><td className="num">{i.price ? Math.round(((i.price - i.cost) / i.price) * 100) : 0}%</td>
          </tr>))}</tbody></table></div>
        : <p className="empty">{q ? "Nothing matches." : "No parts yet. Add the parts you stock so you can put them on tickets and see what's running low."}</p>}
    </>
  );
}
