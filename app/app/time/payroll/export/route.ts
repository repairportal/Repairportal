import { requireStore } from "@/lib/auth";
import { loadPayroll } from "@/lib/payrollData";
import { csvCell } from "@/lib/payroll";
import { addDays, hoursDecimal } from "@/lib/time";

export const dynamic = "force-dynamic";

const dollars = (c: number) => (c / 100).toFixed(2);

export async function GET(req: Request) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const p = new URL(req.url).searchParams.get("p") ?? undefined;
  const { period, rows, emails } = await loadPayroll(store, p);
  const last = addDays(period.end, -1);
  const head = ["Employee", "Email", "Period start", "Period end", "Hourly rate", "Regular hours", "Overtime hours", "Total hours", "Regular pay", "Overtime pay", "Gross pay", "Shifts", "Open shifts not counted"];
  const lines = rows
    .filter((r) => r.totalMin > 0 || r.open > 0)
    .map((r) => [r.name, emails.get(r.membershipId) ?? "", period.start, last, dollars(r.rateCents), hoursDecimal(r.regMin), hoursDecimal(r.otMin), hoursDecimal(r.totalMin), dollars(r.regPay), dollars(r.otPay), dollars(r.gross), r.shifts, r.open]);
  const csv = [head, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payroll-${period.start}-to-${last}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
