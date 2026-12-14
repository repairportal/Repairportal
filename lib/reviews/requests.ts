import "server-only";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { appUrl } from "@/lib/stripe";
import { sendEmail } from "@/lib/notify";
import { canTextCustomers, textCustomer } from "./texts";

const HOUR = 36e5;
const DAY = 24 * HOUR;
/** Don't ask the same customer again within this many days. */
const REPEAT_DAYS = 90;

/**
 * Find repairs picked up recently (ticket marked Done) and send the customer a
 * "how did we do?" link. Safe to run often: each ticket gets at most one request.
 * Pass a storeId to sweep one shop, or nothing to sweep every shop that has it turned on.
 */
export async function sweepReviewRequests(storeId?: string) {
  const settings = await prisma.reviewSettings.findMany({ where: { requestOn: true, ...(storeId ? { storeId } : {}) }, include: { store: true } });
  let sent = 0;
  for (const s of settings) {
    const now = Date.now();
    const canText = await canTextCustomers(s.storeId);
    const tickets = await prisma.ticket.findMany({
      where: {
        storeId: s.storeId,
        status: "DONE",
        closedAt: { gte: new Date(now - 3 * DAY), lte: new Date(now - s.requestDelayHours * HOUR) },
        NOT: { id: { in: (await prisma.reviewRequest.findMany({ where: { storeId: s.storeId, createdAt: { gte: new Date(now - 4 * DAY) } }, select: { ticketId: true } })).flatMap((r) => (r.ticketId ? [r.ticketId] : [])) } },
      },
      include: { customer: true, device: true },
      take: 50,
    });
    for (const t of tickets) {
      const recent = await prisma.reviewRequest.findFirst({ where: { storeId: s.storeId, customerId: t.customerId, createdAt: { gte: new Date(now - REPEAT_DAYS * DAY) } } });
      const phone = t.customer.phone;
      const email = t.customer.email;
      const useSms = (s.requestChannel === "sms" || s.requestChannel === "both") && !!phone && canText;
      const useEmail = (s.requestChannel === "email" || s.requestChannel === "both" || (!useSms && s.requestChannel === "sms")) && !!email;
      const token = randomBytes(16).toString("base64url");
      const base = { storeId: s.storeId, ticketId: t.id, customerId: t.customerId, token, sendAt: new Date() };
      if (recent || (!useSms && !useEmail)) {
        await prisma.reviewRequest.create({ data: { ...base, status: "skipped", error: recent ? "Asked recently" : "No phone or email" } }).catch(() => null);
        continue;
      }
      const req = await prisma.reviewRequest.create({ data: { ...base, channel: useSms && useEmail ? "both" : useSms ? "sms" : "email", to: [useSms ? phone : "", useEmail ? email : ""].filter(Boolean).join(", ") } }).catch(() => null);
      if (!req) continue; // another sweep got there first
      const first = t.customer.name.split(" ")[0];
      const what = [t.device?.brand, t.device?.model].filter(Boolean).join(" ") || "device";
      const link = `${appUrl()}/r/${token}`;
      const text = `Hi ${first}, thanks for choosing ${s.store.name}! How did we do with your ${what} repair? ${link}`;
      const results = await Promise.all([
        useSms ? textCustomer(s.storeId, phone, `${text} Reply STOP to opt out.`, { customerId: t.customerId, ticketId: t.id }) : null,
        useEmail ? sendEmail(email, `How did we do, ${first}?`, `${text}\n\nIt takes 10 seconds and helps a small local shop a lot.\n\n${s.store.name}${s.store.phone ? `\n${s.store.phone}` : ""}`) : null,
      ]);
      const ok = results.some((r) => r?.ok);
      const err = results.flatMap((r) => (r && !r.ok ? [r.error] : [])).join("; ");
      await prisma.reviewRequest.update({ where: { id: req.id }, data: ok ? { status: "sent", sentAt: new Date(), error: err } : { status: "failed", error: err } });
      if (ok) sent++;
    }
  }
  return { sent };
}
