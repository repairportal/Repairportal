import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { deleteEntry, saveEntry } from "@/app/actions/timeclock";
import TimeTabs from "@/components/TimeTabs";
import { computePayroll, LONG_SHIFT_MINUTES, periodFor, shiftMinutes } from "@/lib/payroll";
import { addDays, dayKey, fmtDayKey, fmtMinutes, fmtTime, isDayKey, startOfDay, toLocalInput, todayKey } from "@/lib/time";

export const metadata = { title: "Timesheets" };
export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  time: "Enter a clock-in time.",
  order: "Clock-out must be after clock-in.",
  long: "A shift can't be longer than 24 hours. Split it into two.",
  who: "Pick a team member.",
};

export default async function Timesheets({ searchParams }: { searchParams: Promise<{ p?: string; error?: string }> }) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const sp = await searchParams;
  const tz = store.timezone;
  const period = periodFor(sp.p && isDayKey(sp.p) ? sp.p : todayKey(tz), store.payAnchor, store.payFrequency);
  const back = `/app/time/timesheets?p=${period.start}`;
  const [members, entries] = await Promise.all([
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    prisma.timeEntry.findMany({
      where: { storeId: store.id, clockIn: { gte: startOfDay(period.start, tz), lt: startOfDay(period.end, tz) } },
      orderBy: { clockIn: "asc" },
    }),
  ]);
  const rows = computePayroll(entries, members.map((m) => ({ id: m.id, name: m.user.name, hourlyRateCents: m.hourlyRateCents })), period.start, period.end, store.payAnchor, tz);
  const label = `${fmtDayKey(period.start, { month: "short", day: "numeric" })} – ${fmtDayKey(addDays(period.end, -1), { month: "short", day: "numeric", year: "numeric" })}`;
  const problems = entries.filter((e) => !e.clockOut || shiftMinutes(e) > LONG_SHIFT_MINUTES).length;
  const defaultIn = toLocalInput(startOfDay(period.start, tz), tz).slice(0, 11) + "09:00";

  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      <div className="row"><h1>Timesheets</h1></div>
      <TimeTabs on="/app/time/timesheets" manage />
      <div className="row">
        <Link className="btn sm" href={`?p=${addDays(period.start, -period.len)}`}>‹ Previous</Link>
        <b>{label}</b>
        <Link className="btn sm" href={`?p=${period.end}`}>Next ›</Link>
        <span className="sp" />
        <Link className="btn sm" href={`/app/time/payroll?p=${period.start}`}>See payroll for this period</Link>
      </div>
      {sp.error && <div className="err">{ERR[sp.error] ?? "Could not save that change."}</div>}
      {problems > 0 && <div className="warn">{problems} shift{problems === 1 ? " needs" : "s need"} a look: still clocked in, or longer than 12 hours. Open shifts are not paid until they have a clock-out time.</div>}

      {rows.map((r) => {
        const mine = entries.filter((e) => e.membershipId === r.membershipId);
        return (
          <div key={r.membershipId} className="card">
            <div className="row" style={{ marginBottom: 8 }}>
              <h2>{r.name}</h2><span className="sp" />
              <span className="small mut">Regular {fmtMinutes(r.regMin)} · Overtime {fmtMinutes(r.otMin)} · <b style={{ color: "var(--ink)" }}>Total {fmtMinutes(r.totalMin)}</b></span>
            </div>
            {mine.length ? (
              <div className="grid" style={{ gap: 6 }}>
                {mine.map((e) => {
                  const min = shiftMinutes(e);
                  const flag = !e.clockOut ? "Still clocked in" : min > LONG_SHIFT_MINUTES ? "Over 12 hours" : "";
                  return (
                    <details key={e.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                      <summary style={{ cursor: "pointer", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <b style={{ minWidth: 110 }}>{fmtDayKey(dayKey(e.clockIn, tz))}</b>
                        <span>{fmtTime(e.clockIn, tz)} – {e.clockOut ? fmtTime(e.clockOut, tz) : "…"}</span>
                        <span className="mut">{fmtMinutes(min)}</span>
                        {flag && <span className="badge" style={{ ["--c" as string]: "#d92d20" }}>{flag}</span>}
                        {e.editedBy && <span className="small mut">Changed by {e.editedBy}</span>}
                        {e.note && <span className="small mut">“{e.note}”</span>}
                        <span className="sp" /><span className="small" style={{ color: "var(--acc)" }}>Fix</span>
                      </summary>
                      <form action={saveEntry} className="grid g3" style={{ marginTop: 10, alignItems: "end" }}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} />
                        <label>Clock in<input type="datetime-local" name="clockIn" defaultValue={toLocalInput(e.clockIn, tz)} required /></label>
                        <label>Clock out<input type="datetime-local" name="clockOut" defaultValue={toLocalInput(e.clockOut, tz)} /></label>
                        <label>Reason for change<input name="note" defaultValue={e.note} placeholder="e.g. forgot to clock out" /></label>
                        <div className="row"><button className="pri sm">Save</button></div>
                      </form>
                      <form action={deleteEntry} style={{ marginTop: 6 }}><input type="hidden" name="id" value={e.id} /><button className="sm ghost danger">Delete this shift</button></form>
                    </details>
                  );
                })}
              </div>
            ) : <p className="empty">No shifts in this period.</p>}
          </div>
        );
      })}

      <form action={saveEntry} className="card grid">
        <h2>Add a missed shift</h2>
        <input type="hidden" name="back" value={back} />
        <div className="grid g3" style={{ alignItems: "end" }}>
          <label>Team member<select name="membershipId" required>{members.map((m) => <option key={m.id} value={m.id}>{m.user.name}</option>)}</select></label>
          <label>Clock in<input type="datetime-local" name="clockIn" defaultValue={defaultIn} required /></label>
          <label>Clock out<input type="datetime-local" name="clockOut" /></label>
        </div>
        <label>Reason<input name="note" placeholder="e.g. phone died, forgot to clock in" /></label>
        <div className="row"><span className="small mut">Times are in your shop's time zone. Every change is marked with your name.</span><span className="sp" /><button className="pri">Add shift</button></div>
      </form>
    </div>
  );
}
