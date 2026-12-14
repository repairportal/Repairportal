export const cents = (v: FormDataEntryValue | string | null | undefined) => {
  const n = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
export const int = (v: FormDataEntryValue | string | null | undefined, d = 0) => {
  const n = parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : d;
};
export const str = (v: FormDataEntryValue | null | undefined) => String(v ?? "").trim();
export const digits = (s: string) => s.replace(/\D/g, "");

export function money(c: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format((c || 0) / 100);
  } catch {
    return "$" + ((c || 0) / 100).toFixed(2);
  }
}
export const fmtDate = (d?: Date | null) =>
  d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
export const fmtDateTime = (d?: Date | null) =>
  d ? d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
export const dateInput = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
