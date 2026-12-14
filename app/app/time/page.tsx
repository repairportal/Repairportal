import Link from "next/link";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { punchFor, punchSelf } from "@/app/actions/timeclock";
import TimeTabs from "@/components/TimeTabs";
import { computePayroll, periodFor, shiftMinutes } from "@/lib/payroll";
import { addDays, daysBetween, fmtDateTimeTz, fmtDayKey, fmtMinutes, fmtTime, startOfDay, todayKey } from "@/lib/time";

export const metadata = { title: "Time clock" };
export const dynamic = "force-dynamic";

export default async function TimeClock() {
  const { store, role, membershipId, user } = await requireStore();
  const tz = store.timezone;
  const manage = canManage(role);
  const today = todayKey(tz);
  const period = periodFor(today, store.payAnchor, store.payFrequency);
  const weekStart = addDays(store.payAnchor, Math.floor(daysBetween(store.payAnchor, today) / 7) * 7);
  const [members, open, mine] = await Promise.all([
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    prisma.timeEntry.findMany({ where: { storeId: store.id, clockOut: null } }),
    prisma.timeEntry.findMany({ where: { storeId: store.id, membershipId, clockIn: { gte: startOfDay(addDays(period.start, -1), tz) } }, orderBy: { clockIn: "desc" } }),
  ]);
  const openBy = new Map(open.map((e) => [e.membershipId, e]));
  const myOpen = openBy.get(membershipId);
  const me = [{ id: membershipId, name: user.name, hourlyRateCents: 0 }];
  // Count the open shift so far, so the totals move while you work.
  const live = mine.map((e) => (e.clockOut ? e : { ...e, clockOut: new Date() }));
  const wk = computePayroll(live, me, weekStart, addDays(weekStart, 7), store.payAnchor, tz)[0];
  const pp = computePayroll(live, me, period.start, period.end, store.payAnchor, tz)[0];

  return (
    <div className="grid" style={{ maxWidth: 980 }}>
      <div className="row"><h1>Time clock</h1><span className="sp" /><Link className="btn" href="/app/time/kiosk">Shared tablet mode</Link></div>
      <TimeTabs on="/app/time" manage={manage} />

      <div className="card" style={{ display: "grid", gap: 14, justifyItems: "center", textAlign: "center", padding: "28px 16px" }}>
        <div className="mut small">{user.name}</div>
        {myOpen ? (
          <>
            <h2 style={{ fontSize: 26 }}>You're clocked in</h2>
            <div className="mut">Since {fmtTime(myOpen.clockIn, tz)} · {fmtMinutes(shiftMinutes(myOpen))} so far</div>
          </>
        ) : (
          <>
            <h2 style={{ fontSize: 26 }}>You're clocked out</h2>
            <div className="mut">Tap the button when you start working.</div>
          </>
        )}
        <form action={punchSelf}>
          <button className={myOpen ? "" : "pri"} style={{ minWidth: 220, minHeight: 64, fontSize: 20, fontWeight: 700 }}>{myOpen ? "Clock out" : "Clock in"}</button>
        </form>
        <div className="small mut">Taking an unpaid break? Clock out, then clock back in when you return.</div>
      </div>

      <div className="kpis">
        <div className="kpi"><span>Your hours this week</span><b>{fmtMinutes(wk.totalMin)}</b></div>
        <div className="kpi"><span>Overtime this week</span><b>{fmtMinutes(wk.otMin)}</b></div>
        <div className="kpi"><span>This pay period ({fmtDayKey(period.start, { month: "short", day: "numeric" })} – {fmtDayKey(addDays(period.end, -1), { month: "short", day: "numeric" })})</span><b>{fmtMinutes(pp.totalMin)}</b></div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Who's working</h2>
          <table><tbody>{members.map((m) => {
            const e = openBy.get(m.id);
            return (
              <tr key={m.id}>
                <td><b>{m.user.name}</b><div className="small mut">{e ? `In since ${fmtTime(e.clockIn, tz)} · ${fmtMinutes(shiftMinutes(e))}` : "Clocked out"}</div></td>
                <td className="num">
                  {manage && m.id !== membershipId ? (
                    <form action={punchFor}><input type="hidden" name="membershipId" value={m.id} /><button className="sm">{e ? "Clock out" : "Clock in"}</button></form>
                  ) : e ? <span className="badge" style={{ ["--c" as string]: "#14a173" }}>Working</span> : null}
                </td>
              </tr>
            );
          })}</tbody></table>
        </div>
        <div className="card">
          <h2>Your recent shifts</h2>
          {mine.length ? (
            <table><thead><tr><th>Started</th><th>Ended</th><th className="num">Hours</th></tr></thead><tbody>
              {mine.slice(0, 10).map((e) => (
                <tr key={e.id}><td>{fmtDateTimeTz(e.clockIn, tz)}</td><td>{e.clockOut ? fmtTime(e.clockOut, tz) : <i>Still in</i>}</td><td className="num">{fmtMinutes(shiftMinutes(e))}</td></tr>
              ))}
            </tbody></table>
          ) : <p className="empty">No shifts yet this pay period.</p>}
          {!manage && <p className="small mut">Missed a punch? Ask a manager to fix it on the timesheet.</p>}
        </div>
      </div>
    </div>
  );
}
