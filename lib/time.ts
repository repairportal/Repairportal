/**
 * Time-zone helpers. Dates are stored in UTC; days, workweeks and report periods
 * follow the store's own time zone (Store.timezone).
 * A "day key" is a calendar date string "YYYY-MM-DD" in the store's zone.
 */

export const DEFAULT_TZ = "America/New_York";

export const US_TIMEZONES: [string, string][] = [
  ["America/New_York", "Eastern"],
  ["America/Chicago", "Central"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
  ["America/Puerto_Rico", "Puerto Rico"],
];

export function validTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const partsCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    partsCache.set(tz, f);
  }
  return f;
}

/** Wall-clock parts of an instant in a zone. */
export function zoned(d: Date, tz = DEFAULT_TZ) {
  const p = fmt(tz).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return { y: g("year"), m: g("month"), d: g("day"), h: g("hour") % 24, mi: g("minute"), s: g("second") };
}

/** Minutes the zone is ahead of UTC at that instant (New York in winter: -300). */
function offsetMin(d: Date, tz: string) {
  const z = zoned(d, tz);
  return (Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi, z.s) - Math.floor(d.getTime() / 1000) * 1000) / 60000;
}

/** The instant when the wall clock in `tz` reads y-m-d h:mi. */
export function fromZoned(y: number, m: number, d: number, h = 0, mi = 0, tz = DEFAULT_TZ) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const o1 = offsetMin(new Date(guess), tz);
  let t = guess - o1 * 60000;
  const o2 = offsetMin(new Date(t), tz);
  if (o2 !== o1) t = guess - o2 * 60000;
  return new Date(t);
}

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const parseKey = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return { y, m, d };
};

export const isDayKey = (k: string) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(Date.UTC(...(k.split("-").map(Number) as [number, number, number])));

/** Calendar date of an instant in the zone. */
export function dayKey(d: Date, tz = DEFAULT_TZ) {
  const z = zoned(d, tz);
  return keyOf(z.y, z.m, z.d);
}
export function todayKey(tz = DEFAULT_TZ) {
  return dayKey(new Date(), tz);
}
export function addDays(key: string, n: number) {
  const { y, m, d } = parseKey(key);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return keyOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}
/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string) {
  const A = parseKey(a), B = parseKey(b);
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 864e5);
}
/** Midnight at the start of that calendar day in the zone. */
export function startOfDay(key: string, tz = DEFAULT_TZ) {
  const { y, m, d } = parseKey(key);
  return fromZoned(y, m, d, 0, 0, tz);
}
export function monthStartKey(key: string) {
  const { y, m } = parseKey(key);
  return keyOf(y, m, 1);
}
export function addMonths(key: string, n: number) {
  const { y, m } = parseKey(key);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return keyOf(t.getUTCFullYear(), t.getUTCMonth() + 1, 1);
}

/** "Mon, Dec 14" for a day key. */
export function fmtDayKey(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  const { y, m, d } = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}
export function fmtTime(d: Date | null | undefined, tz = DEFAULT_TZ) {
  return d ? d.toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }) : "";
}
export function fmtDateTimeTz(d: Date | null | undefined, tz = DEFAULT_TZ) {
  return d ? d.toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
}

/** Value for <input type="datetime-local"> showing the store's wall clock. */
export function toLocalInput(d: Date | null | undefined, tz = DEFAULT_TZ) {
  if (!d) return "";
  const z = zoned(d, tz);
  return `${keyOf(z.y, z.m, z.d)}T${pad(z.h)}:${pad(z.mi)}`;
}
/** Parse a datetime-local value as the store's wall clock. */
export function fromLocalInput(v: string, tz = DEFAULT_TZ) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v.trim());
  if (!m) return null;
  return fromZoned(+m[1], +m[2], +m[3], +m[4], +m[5], tz);
}

/** "7h 05m" */
export function fmtMinutes(min: number) {
  const m = Math.max(0, Math.round(min));
  return `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
}
/** "7.08" decimal hours, for payroll. */
export const hoursDecimal = (min: number) => (Math.round((min / 60) * 100) / 100).toFixed(2);
