import "server-only";
import { prisma } from "@/lib/db";
import { sendSms, type SendResult } from "@/lib/notify";
import { e164, lineToken, sendText, twilio } from "@/lib/phone";

/**
 * Text a customer from the shop's own number (phone module), so replies land in the shop's message inbox.
 * No platform-wide fallback: customers should only ever hear from the shop's number.
 */
export async function textCustomer(storeId: string, to: string, body: string, opts: { customerId?: string | null; ticketId?: string | null } = {}): Promise<SendResult> {
  const line = await prisma.phoneLine.findUnique({ where: { storeId } });
  if (!line) return { ok: false, error: "This shop has no phone line set up for texting." };
  try {
    await sendText(line, to, body, { ...opts, author: "Review request" });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Text failed: ${(e as Error).message}`.slice(0, 200) };
  }
}

/** Text the owner: from the shop's number when it has one, otherwise from the platform sender. */
export async function textOwner(storeId: string, to: string, body: string): Promise<SendResult> {
  const line = await prisma.phoneLine.findUnique({ where: { storeId } });
  if (!line) return sendSms(to, body);
  try {
    // Like the phone module's own owner alerts: sent from the shop number, not logged in the customer inbox.
    await twilio(line.accountSid, lineToken(line), "/Messages.json", { From: line.number, To: e164(to), Body: body.slice(0, 1500) });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Text failed: ${(e as Error).message}`.slice(0, 200) };
  }
}

export async function canTextCustomers(storeId: string) {
  return !!(await prisma.phoneLine.findUnique({ where: { storeId }, select: { id: true } }));
}
