import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import type { Role } from "@prisma/client";
import { canWrite } from "./billing";

const COOKIE = "rp_session";
const DAYS = 30;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
export async function checkPassword(pw: string, h: string) {
  return bcrypt.compare(pw, h);
}

export async function startSession(userId: string, storeId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await prisma.session.create({ data: { id: hash(token), userId, storeId, expiresAt } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: hash(token) } });
  jar.delete(COOKIE);
}

export async function getSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.session.findUnique({ where: { id: hash(token) }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  const m = await prisma.membership.findUnique({
    where: { userId_storeId: { userId: s.userId, storeId: s.storeId } },
    include: { store: true },
  });
  if (!m) return null;
  return { user: s.user, store: m.store, role: m.role, membershipId: m.id };
}

/**
 * Every page and action inside the app calls this. All queries must filter by ctx.store.id.
 * When the shop's trial or subscription has lapsed, server actions (anything that changes data)
 * are refused and sent to the billing page; pages still load so the shop can see its data.
 * Pass { allowLocked: true } only for actions a locked shop must still reach (billing).
 */
export async function requireStore(roles?: Role[], opts?: { allowLocked?: boolean }) {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  if (roles && !roles.includes(ctx.role)) redirect("/app?denied=1");
  // Billing locks apply only once Stripe is switched on, so shops are never locked out with no way to pay.
  if (process.env.STRIPE_SECRET_KEY && !opts?.allowLocked && !canWrite(ctx.store) && (await headers()).has("next-action")) redirect("/app/settings/billing?locked=1");
  return ctx;
}

export const canManage = (r: Role) => r === "OWNER" || r === "MANAGER";
