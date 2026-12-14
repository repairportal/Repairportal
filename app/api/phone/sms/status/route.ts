import { prisma } from "@/lib/db";
import { forbidden, readHook } from "@/lib/phone";

/** Twilio: delivery status of a text we sent (queued → sent → delivered / failed). */
export async function POST(req: Request) {
  const hook = await readHook(req, "From");
  if (!hook) return forbidden();
  const { line, params: p } = hook;
  if (p.MessageSid && p.MessageStatus)
    await prisma.phoneMessage.updateMany({ where: { sid: p.MessageSid, storeId: line.storeId }, data: { status: p.MessageStatus } });
  return new Response(null, { status: 204 });
}
