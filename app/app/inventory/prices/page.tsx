import { requireStore } from "@/lib/auth";
import { SUPPLIERS } from "@/lib/suppliers";
import PriceImport from "@/components/PriceImport";

export const metadata = { title: "Update prices" };

export default async function Prices() {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <h1>Update part prices from your supplier</h1>
      <p className="mut" style={{ margin: 0 }}>Import your supplier's price list and every matching part gets its new cost. Parts set to price automatically get a new sell price{store.partMarkupBps ? ` (cost + ${store.partMarkupBps / 100}%)` : " (same as supplier price)"}, so repair quotes stay current without checking supplier sites.</p>
      <PriceImport />
      <div className="card">
        <h2>Live supplier connections</h2>
        <p className="small mut" style={{ marginTop: 0 }}>Live connections pull prices and let you order parts from a ticket. Each one needs a partner agreement with the supplier.</p>
        <table><tbody>{SUPPLIERS.filter((s) => s.id !== "csv").map((s) => <tr key={s.id}><td><b>{s.name}</b></td><td className="small mut">{s.status}</td><td><button className="sm" disabled>Connect</button></td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
