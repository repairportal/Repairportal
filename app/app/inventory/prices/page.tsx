import { requireStore } from "@/lib/auth";
import { SUPPLIERS } from "@/lib/suppliers";
import PriceImport from "@/components/PriceImport";

export const metadata = { title: "Update prices" };

export default async function Prices() {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <h1>Import a supplier catalogue</h1>
      <p className="mut" style={{ margin: 0 }}>Import your supplier's catalogue or price list (their official CSV export or feed) to build your parts list. Every matching part gets its new cost. Screens are filtered to the grades you sell: Incell and Soft OLED for iPhone, OLED and Premium for Samsung. Parts set to price automatically get a new sell price{store.partMarkupBps ? ` (cost + ${store.partMarkupBps / 100}%)` : " (same as supplier price)"}, so repair quotes stay current without checking supplier sites.</p>
      <PriceImport />
      <div className="card">
        <h2>Live supplier connections</h2>
        <p className="small mut" style={{ marginTop: 0 }}>Live connections pull prices automatically and send orders to your supplier cart.</p>
        <table><tbody>{SUPPLIERS.filter((s) => s.id !== "csv").map((s) => <tr key={s.id}><td><b>{s.name}</b></td><td className="small mut">{s.status}</td><td><button className="sm" disabled>{s.live ? "Coming soon" : "Use import"}</button></td></tr>)}</tbody></table>
      </div>
    </div>
  );
}
