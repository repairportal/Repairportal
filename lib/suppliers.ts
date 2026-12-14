/**
 * Supplier connections. Each live supplier needs a partner agreement and API credentials from that supplier,
 * stored per store. Until a supplier is connected, stores keep prices current by importing the supplier's
 * price list (CSV) on the Inventory > Update prices page, which works with any supplier.
 */
export type SupplierPart = { sku: string; name: string; cost: number; category?: string; inStock?: boolean; url?: string };
export interface SupplierAdapter {
  id: string;
  name: string;
  /** Search the supplier catalog (e.g. "iPhone 13 screen"). */
  search(query: string, creds: Record<string, string>): Promise<SupplierPart[]>;
  /** Current cost for a list of supplier SKUs. */
  prices(skus: string[], creds: Record<string, string>): Promise<SupplierPart[]>;
}

export const SUPPLIERS = [
  {
    id: "mobilesentrix",
    name: "MobileSentrix",
    live: true,
    status: "Live connection possible: MobileSentrix offers a partner integration (catalog import, real-time cost and stock, send purchase orders to your MobileSentrix cart). Needs Repairportal to be approved as a MobileSentrix integration partner, then each shop links its MobileSentrix account.",
  },
  {
    id: "phonelcdparts",
    name: "PhoneLCDParts",
    live: false,
    status: "No public integration found. Use price-list import; ask your PhoneLCDParts rep for a product price export (CSV) or a partner feed.",
  },
  {
    id: "cpp-express",
    name: "Cell Phone Parts Express",
    live: false,
    status: "No public integration found. Use price-list import; ask your account rep for a product price export (CSV) or a partner feed.",
  },
  { id: "csv", name: "Any supplier (price list import)", live: false, status: "Available now" },
];

/** Parse a supplier price list. Accepts headers like sku/part number, name/description, cost/price, category. */
export function parsePriceList(text: string): SupplierPart[] {
  const rows = parseCSV(text.trim());
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const iSku = col("sku", "part number", "part #", "item number", "item #");
  const iName = col("name", "description", "title", "product");
  const iCost = col("cost", "price", "your price", "wholesale");
  const iCat = col("category", "type");
  if (iName < 0 || iCost < 0) throw new Error("The price list needs a name (or description) column and a cost (or price) column.");
  return rows.slice(1).flatMap((r) => {
    const cost = Math.round(parseFloat((r[iCost] ?? "").replace(/[^0-9.]/g, "")) * 100);
    const name = (r[iName] ?? "").trim();
    if (!name || !Number.isFinite(cost)) return [];
    return [{ sku: iSku >= 0 ? (r[iSku] ?? "").trim() : "", name, cost, category: iCat >= 0 ? (r[iCat] ?? "").trim() : undefined }];
  });
}

function parseCSV(s: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  const delim = (s.split("\n")[0].match(/\t/g)?.length ?? 0) > (s.split("\n")[0].match(/,/g)?.length ?? 0) ? "\t" : ",";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cur); out.push(row); row = []; cur = ""; }
    else cur += c;
  }
  row.push(cur); out.push(row);
  return out.filter((r) => r.some((x) => x.trim()));
}
