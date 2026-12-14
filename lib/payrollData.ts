import "server-only";
import { prisma } from "./db";
import { computePayroll, periodFor } from "./payroll";
import { addDays, isDayKey, startOfDay, todayKey } from "./time";

type StoreLike = { id: string; timezone: string; payAnchor: string; payFrequency: string };

/** Payroll rows for the pay period containing `p` (default: the last finished period). */
export async function loadPayroll(store: StoreLike, p?: string) {
  const tz = store.timezone;
  const current = periodFor(todayKey(tz), store.payAnchor, store.payFrequency);
  const period = p && isDayKey(p) ? periodFor(p, store.payAnchor, store.payFrequency) : periodFor(addDays(current.start, -1), store.payAnchor, store.payFrequency);
  const [members, entries] = await Promise.all([
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    prisma.timeEntry.findMany({ where: { storeId: store.id, clockIn: { gte: startOfDay(period.start, tz), lt: startOfDay(period.end, tz) } } }),
  ]);
  const rows = computePayroll(entries, members.map((m) => ({ id: m.id, name: m.user.name, hourlyRateCents: m.hourlyRateCents })), period.start, period.end, store.payAnchor, tz);
  return { period, rows, current, emails: new Map(members.map((m) => [m.id, m.user.email])) };
}

