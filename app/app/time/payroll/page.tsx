import Link from "next/link";
import { requireStore } from "@/lib/auth";
import TimeTabs from "@/components/TimeTabs";
import { loadPayroll } from "@/lib/payrollData";
import { money } from "@/lib/format";
import { addDays, fmtDayKey, hoursDecimal } from "@/lib/time";

export const metadata = { title: "Payroll" };
export const dynamic = "force-dynamic";

export default async function Payroll({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const { period, rows, current } = await loadPayroll(store, (await searchParams).p);
  const m = (v: number) => money(v, store.currency);
  const label = `${fmtDayKey(period.start, { month: "short", day: "numeric" })} – ${fmtDayKey(addDays(period.end, -1), { month: "short", day: "numeric", year: "numeric" })}`;
  const worked = rows.filter((r) => r.totalMin > 0 || r.open > 0);
  const sum = (k: "regMin" | "otMin" | "totalMin" | "gross") => worked.reduce((s, r) => s + r[k], 0);
  const noRate = worked.filter((r) => !r.rateCents);
  const open = worked.reduce((s, r) => s + r.open, 0);
  const inProgress = period.start === current.start;

  return (
    <div className="grid" style={{ maxWidth: 1100 }}>
      <div className="row"><h1>Payroll</h1></div>
      <TimeTabs on="/app/time/payroll" manage />
      <div className="row">
        <Link className="btn sm" href={`?p=${addDays(period.start, -period.len)}`}>‹ Previous</Link>
        <b>{label}</b>
        <Link className="btn sm" href={`?p=${period.end}`}>Next ›</Link>
        <span className="sp" />
        <Link className="btn sm" href={`/app/time/timesheets?p=${period.start}`}>Check timesheets</Link>
        <a className="btn pri sm" href={`/app/time/payroll/export?p=${period.start}`} download>Download spreadsheet (CSV)</a>
      </div>
      {inProgress && <div className="warn">This pay period is still going. Numbers will change until it ends on {fmtDayKey(addDays(period.end, -1))}.</div>}
      {open > 0 && <div className="warn">{open} shift{open === 1 ? " is" : "s are"} still clocked in and not counted. <Link href={`/app/time/timesheets?p=${period.start}`}>Fix on the timesheet</Link>.</div>}
      {noRate.length > 0 && <div className="warn">No hourly rate set for {noRate.map((r) => r.name).join(", ")}. <Link href="/app/time/settings">Set pay rates</Link>.</div>}

      <div className="kpis">
        <div className="kpi"><span>Total hours</span><b>{hoursDecimal(sum("totalMin"))}</b></div>
        <div className="kpi"><span>Overtime hours</span><b>{hoursDecimal(sum("otMin"))}</b></div>
        <div className="kpi hot"><span>Gross pay (before taxes)</span><b>{m(sum("gross"))}</b></div>
      </div>

      <div className="card scroll">
        {worked.length ? (
          <table>
            <thead><tr><th>Team member</th><th className="num">Rate</th><th className="num">Regular hrs</th><th className="num">Overtime hrs</th><th className="num">Regular pay</th><th className="num">Overtime pay (1.5×)</th><th className="num">Gross pay</th></tr></thead>
            <tbody>
              {worked.map((r) => (
                <tr key={r.membershipId}>
                  <td><b>{r.name}</b>{r.long > 0 && <div className="small" style={{ color: "var(--bad)" }}>{r.long} shift{r.long === 1 ? "" : "s"} over 12 hours</div>}</td>
                  <td className="num">{r.rateCents ? m(r.rateCents) + "/hr" : <span className="mut">Not set</span>}</td>
                  <td className="num">{hoursDecimal(r.regMin)}</td>
                  <td className="num">{hoursDecimal(r.otMin)}</td>
                  <td className="num">{m(r.regPay)}</td>
                  <td className="num">{m(r.otPay)}</td>
                  <td className="num"><b>{m(r.gross)}</b></td>
                </tr>
              ))}
              <tr><td><b>Total</b></td><td /><td className="num"><b>{hoursDecimal(sum("regMin"))}</b></td><td className="num"><b>{hoursDecimal(sum("otMin"))}</b></td><td /><td /><td className="num"><b>{m(sum("gross"))}</b></td></tr>
            </tbody>
          </table>
        ) : <p className="empty">Nobody clocked any time in this pay period.</p>}
      </div>

      <div className="card small mut">
        <h3 style={{ color: "var(--ink)" }}>How this is worked out</h3>
        <p>Hours over 40 in a workweek are paid at 1.5 times the hourly rate (the federal rule). Workweeks start on {fmtDayKey(store.payAnchor, { weekday: "long" })}. A shift counts on the day it started. Some states have extra daily overtime rules (for example California); check with your accountant if that applies to you.</p>
        <p style={{ marginBottom: 0 }}>This is gross pay before taxes and deductions. To actually pay your team and file payroll taxes, upload the spreadsheet to a payroll service such as Gusto, ADP or QuickBooks Payroll.</p>
      </div>
    </div>
  );
}
