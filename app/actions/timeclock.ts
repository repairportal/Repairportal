"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { canManage, checkPassword, hashPassword, requireStore } from "@/lib/auth";
import { cents, str } from "@/lib/format";
import { fmtTime, fromLocalInput, isDayKey, validTimezone } from "@/lib/time";
import type { FormState } from "./auth";

const refresh = () => revalidatePath("/app/time", "layout");

/** Clock a team member in, or out if they are already in. Returns what happened. */
async function toggle(storeId: string, membershipId: string, by = "") {
  const open = await prisma.timeEntry.findFirst({ where: { storeId, membershipId, clockOut: null }, orderBy: { clockIn: "desc" } });
  const now = new Date();
  if (open) {
    await prisma.timeEntry.update({ where: { id: open.id }, data: { clockOut: now, ...(by ? { editedBy: by } : {}) } });
    return { in: false, at: now };
  }
  await prisma.timeEntry.create({ data: { storeId, membershipId, clockIn: now, editedBy: by } });
  return { in: true, at: now };
}

/** The logged-in person clocks themselves in or out. */
export async function punchSelf() {
  const { store, membershipId } = await requireStore();
  await toggle(store.id, membershipId);
  refresh();
}

/** A manager clocks someone else in or out (e.g. they forgot). */
export async function punchFor(fd: FormData) {
  const { store, role, user } = await requireStore();
  if (!canManage(role)) return;
  const m = await prisma.membership.findFirst({ where: { id: str(fd.get("membershipId")), storeId: store.id } });
  if (!m) return;
  await toggle(store.id, m.id, user.name);
  refresh();
}

/** Shared-tablet clock: pick your name, enter your PIN. */
export async function kioskPunch(_: FormState, fd: FormData): Promise<FormState> {
  const { store } = await requireStore();
  const m = await prisma.membership.findFirst({ where: { id: str(fd.get("membershipId")), storeId: store.id }, include: { user: true } });
  if (!m) return { error: "Pick your name first." };
  if (!m.clockPinHash) return { error: `${m.user.name} has no PIN yet. A manager can set one under Time clock › Settings.` };
  const pin = str(fd.get("pin"));
  if (!/^\d{4,6}$/.test(pin) || !(await checkPassword(pin, m.clockPinHash))) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return { error: "That PIN is not right. Try again." };
  }
  const r = await toggle(store.id, m.id);
  refresh();
  return { ok: `${m.user.name} clocked ${r.in ? "in" : "out"} at ${fmtTime(r.at, store.timezone)}.` };
}

/* ---------- manager fixes ---------- */
export async function saveEntry(fd: FormData) {
  const { store, role, user } = await requireStore();
  if (!canManage(role)) return;
  const back = str(fd.get("back")) || "/app/time/timesheets";
  const go = (err?: string) => redirect(back + (err ? (back.includes("?") ? "&" : "?") + "error=" + err : ""));
  const tz = store.timezone;
  const id = str(fd.get("id"));
  const clockIn = fromLocalInput(str(fd.get("clockIn")), tz);
  const outRaw = str(fd.get("clockOut"));
  const clockOut = outRaw ? fromLocalInput(outRaw, tz) : null;
  if (!clockIn) return go("time");
  if (clockOut && clockOut <= clockIn) return go("order");
  if (clockOut && clockOut.getTime() - clockIn.getTime() > 24 * 36e5) return go("long");
  const data = { clockIn, clockOut, note: str(fd.get("note")).slice(0, 200), editedBy: user.name };
  if (id) {
    await prisma.timeEntry.updateMany({ where: { id, storeId: store.id }, data });
  } else {
    const m = await prisma.membership.findFirst({ where: { id: str(fd.get("membershipId")), storeId: store.id } });
    if (!m) return go("who");
    await prisma.timeEntry.create({ data: { ...data, storeId: store.id, membershipId: m.id } });
  }
  refresh();
  go();
}

export async function deleteEntry(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  await prisma.timeEntry.deleteMany({ where: { id: str(fd.get("id")), storeId: store.id } });
  refresh();
}

/* ---------- settings ---------- */
export async function saveTimeSettings(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can change this." };
  const timezone = str(fd.get("timezone"));
  const payFrequency = str(fd.get("payFrequency")) === "weekly" ? "weekly" : "biweekly";
  const payAnchor = str(fd.get("payAnchor"));
  if (!validTimezone(timezone)) return { error: "Pick a time zone." };
  if (!isDayKey(payAnchor)) return { error: "Pick the first day of a pay period." };
  await prisma.store.update({ where: { id: store.id }, data: { timezone, payFrequency, payAnchor } });
  refresh();
  return { ok: "Saved" };
}

export async function saveStaffPay(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can change pay." };
  const m = await prisma.membership.findFirst({ where: { id: str(fd.get("membershipId")), storeId: store.id } });
  if (!m) return { error: "Team member not found." };
  const rate = cents(fd.get("rate"));
  if (rate < 0 || rate > 100000) return { error: "Enter an hourly rate between $0 and $1,000." };
  const pin = str(fd.get("pin"));
  if (pin && !/^\d{4,6}$/.test(pin)) return { error: "The PIN must be 4 to 6 numbers." };
  await prisma.membership.update({ where: { id: m.id }, data: { hourlyRateCents: rate, ...(pin ? { clockPinHash: await hashPassword(pin) } : {}) } });
  refresh();
  return { ok: pin ? "Saved rate and new PIN" : "Saved" };
}
