import { prisma } from "@/lib/db";
import { customerForNumber, e164, forbidden, readHook, twiml } from "@/lib/phone";

/** Twilio: a customer texted the shop's number. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  const { line, params: p } = hook;
  const from = e164(p.From ?? "");
  const customer = await customerForNumber(line.storeId, from);
  const media = parseInt(p.NumMedia ?? "0", 10) || 0;
  const body = (p.Body ?? "") + (media ? `${p.Body ? "\n" : ""}[${media} picture${media > 1 ? "s" : ""} attached]` : "");
  // Link the text to the customer's most recent open ticket, if they have one.
  const ticket = customer
    ? await prisma.ticket.findFirst({ where: { storeId: line.storeId, customerId: customer.id, status: { not: "DONE" } }, orderBy: { createdAt: "desc" }, select: { id: true } })
    : null;
  await prisma.phoneMessage.upsert({
    where: { sid: p.MessageSid },
    create: { storeId: line.storeId, counterpart: from, customerId: customer?.id ?? null, ticketId: ticket?.id ?? null, direction: "in", body, status: "received", sid: p.MessageSid },
    update: {},
  });
  if (ticket) await prisma.ticketEvent.create({ data: { ticketId: ticket.id, author: customer!.name, text: `Customer texted: “${body.slice(0, 300)}”`, auto: true } });
  return twiml();
}
