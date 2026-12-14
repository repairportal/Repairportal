"use client";
import { useActionState } from "react";
import { saveStaffPay, saveTimeSettings } from "@/app/actions/timeclock";
import { US_TIMEZONES } from "@/lib/time";

const Msg = ({ s }: { s?: { error?: string; ok?: string } }) => (
  <>{s?.error && <span className="err">{s.error}</span>}{s?.ok && <span style={{ color: "var(--good)" }}>{s.ok}</span>}</>
);

export function PayScheduleForm({ timezone, payFrequency, payAnchor }: { timezone: string; payFrequency: string; payAnchor: string }) {
  const [state, action, pending] = useActionState(saveTimeSettings, undefined);
  const zones = US_TIMEZONES.some(([z]) => z === timezone) ? US_TIMEZONES : [[timezone, timezone], ...US_TIMEZONES];
  return (
    <form action={action} className="card grid">
      <h2>Pay schedule</h2>
      <div className="grid g3">
        <label>Shop time zone<select name="timezone" defaultValue={timezone}>{zones.map(([z, l]) => <option key={z} value={z}>{l}</option>)}</select></label>
        <label>How often you pay<select name="payFrequency" defaultValue={payFrequency}><option value="weekly">Every week</option><option value="biweekly">Every two weeks</option></select></label>
        <label>First day of a pay period<input type="date" name="payAnchor" defaultValue={payAnchor} required /></label>
      </div>
      <p className="small mut" style={{ margin: 0 }}>Pick any past date that started a pay period. Workweeks for overtime start on that same weekday.</p>
      <div className="row"><Msg s={state} /><span className="sp" /><button className="pri" disabled={pending}>Save</button></div>
    </form>
  );
}

export function StaffPayForm({ id, name, rate, hasPin }: { id: string; name: string; rate: number; hasPin: boolean }) {
  const [state, action, pending] = useActionState(saveStaffPay, undefined);
  return (
    <form action={action} className="grid g3" style={{ alignItems: "end", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
      <input type="hidden" name="membershipId" value={id} />
      <div><b>{name}</b><div className="small mut">{hasPin ? "PIN is set" : "No PIN yet"}</div></div>
      <label>Hourly rate ($)<input name="rate" type="number" step="0.01" min="0" inputMode="decimal" defaultValue={rate ? (rate / 100).toFixed(2) : ""} placeholder="0.00" /></label>
      <label>{hasPin ? "New PIN (leave blank to keep)" : "Time clock PIN (4–6 numbers)"}<input name="pin" inputMode="numeric" pattern="\d{4,6}" maxLength={6} autoComplete="off" /></label>
      <div className="row" style={{ gridColumn: "1 / -1" }}><Msg s={state} /><span className="sp" /><button className="sm" disabled={pending}>Save</button></div>
    </form>
  );
}
