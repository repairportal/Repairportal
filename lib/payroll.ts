import { addDays, dayKey, daysBetween, DEFAULT_TZ } from "./time";

/** Federal rule: hours over 40 in a workweek are paid at 1.5x. */
export const WEEKLY_OT_MINUTES = 40 * 60;
export const OT_MULTIPLIER = 1.5;
/** Shifts longer than this are flagged for a manager to check (likely a missed clock-out). */
export const LONG_SHIFT_MINUTES = 12 * 60;

export const periodLength = (frequency: string) => (frequency === "weekly" ? 7 : 14);

/** Pay period containing a day. Periods start on the anchor date and repeat every 7 or 14 days. */
export function periodFor(key: string, anchor: string, frequency: string) {
  const len = periodLength(frequency);
  const idx = Math.floor(daysBetween(anchor, key) / len);
  const start = addDays(anchor, idx * len);
  return { start, end: addDays(start, len), len }; // end is exclusive
}

export const shiftMinutes = (e: { clockIn: Date; clockOut: Date | null }, now = new Date()) =>
  Math.max(0, Math.round(((e.clockOut ?? now).getTime() - e.clockIn.getTime()) / 60000));

type Entry = { id: string; membershipId: string; clockIn: Date; clockOut: Date | null };
type Member = { id: string; name: string; hourlyRateCents: number };

export type PayRow = {
  membershipId: string;
  name: string;
  rateCents: number;
  regMin: number;
  otMin: number;
  totalMin: number;
  regPay: number;
  otPay: number;
  gross: number;
  shifts: number;
  open: number;
  long: number;
};

/**
 * Hours and gross pay for one pay period.
 * A shift counts on the day it started (store time zone). Overtime is worked out per
 * workweek (7 days starting on the anchor's weekday), in the order shifts happened.
 * Shifts still open (no clock-out) are not paid until a manager fixes them.
 */
export function computePayroll(entries: Entry[], members: Member[], start: string, end: string, anchor: string, tz = DEFAULT_TZ): PayRow[] {
  const rows = new Map<string, PayRow>();
  for (const m of members)
    rows.set(m.id, { membershipId: m.id, name: m.name, rateCents: m.hourlyRateCents, regMin: 0, otMin: 0, totalMin: 0, regPay: 0, otPay: 0, gross: 0, shifts: 0, open: 0, long: 0 });
  const weekUsed = new Map<string, number>();
  const sorted = [...entries].sort((a, b) => a.clockIn.getTime() - b.clockIn.getTime());
  for (const e of sorted) {
    const k = dayKey(e.clockIn, tz);
    if (k < start || k >= end) continue;
    const row = rows.get(e.membershipId);
    if (!row) continue;
    if (!e.clockOut) {
      row.open++;
      continue;
    }
    const min = shiftMinutes(e);
    row.shifts++;
    if (min > LONG_SHIFT_MINUTES) row.long++;
    const wk = `${e.membershipId}:${Math.floor(daysBetween(anchor, k) / 7)}`;
    const used = weekUsed.get(wk) ?? 0;
    const reg = Math.max(0, Math.min(min, WEEKLY_OT_MINUTES - used));
    weekUsed.set(wk, used + min);
    row.regMin += reg;
    row.otMin += min - reg;
    row.totalMin += min;
  }
  for (const r of rows.values()) {
    r.regPay = Math.round((r.regMin * r.rateCents) / 60);
    r.otPay = Math.round((r.otMin * r.rateCents * OT_MULTIPLIER) / 60);
    r.gross = r.regPay + r.otPay;
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Quote a value for CSV. */
export const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
