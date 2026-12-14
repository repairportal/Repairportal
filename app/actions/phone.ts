"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { encrypt, hasEncryptionKey } from "@/lib/crypto";
import { int, str } from "@/lib/format";
import { e164, hookUrl, lineToken, numberList, sendText, twilio } from "@/lib/phone";
import type { FormState } from "./auth";

/** Connect (or update) the store's Twilio number and point its calls and texts at Repairportal. */
export async function savePhoneLine(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can change phone settings." };
  if (!hasEncryptionKey()) return { error: "The server is missing its encryption key, so phone details can't be saved safely yet. Ask Repairportal support to add ENCRYPTION_KEY." };

  const existing = await prisma.phoneLine.findUnique({ where: { storeId: store.id } });
  const accountSid = str(fd.get("accountSid"));
  const authToken = str(fd.get("authToken"));
  const number = e164(str(fd.get("number")));
  if (!/^AC[0-9a-f]{32}$/i.test(accountSid)) return { error: "The Account SID starts with AC and is 34 characters. Copy it from the Twilio home page." };
  if (!authToken && !existing) return { error: "Paste your Twilio Auth Token." };
  if (number.length < 11) return { error: "Enter the Twilio phone number you bought, with area code." };

  const ringTo = numberList(str(fd.get("ringTo")));
  const alertTo = e164(str(fd.get("alertTo")));
  const settings = {
    ringTo: ringTo.join(","),
    ringSeconds: Math.min(60, Math.max(5, int(fd.get("ringSeconds"), 20))),
    aiAnswer: fd.get("aiAnswer") === "on",
    hours: str(fd.get("hours")).slice(0, 500),
    aiNotes: str(fd.get("aiNotes")).slice(0, 3000),
    alertTo: alertTo.length >= 11 ? alertTo : "",
  };

  const credsChanged = !existing || existing.accountSid !== accountSid || existing.number !== number || !!authToken;
  let numberSid = existing?.numberSid ?? "";
  let authTokenEnc = existing?.authTokenEnc ?? "";
  if (credsChanged) {
    const token = authToken || (existing ? lineToken(existing) : "");
    const taken = await prisma.phoneLine.findFirst({ where: { number, NOT: { storeId: store.id } } });
    if (taken) return { error: "That number is already connected to another shop." };
    try {
      const list = await twilio(accountSid, token, `/IncomingPhoneNumbers.json?PhoneNumber=${encodeURIComponent(number)}`);
      const found = (list.incoming_phone_numbers as { sid: string }[] | undefined)?.[0];
      if (!found) return { error: `Twilio signed in fine, but ${number} isn't in that Twilio account. Check the number.` };
      numberSid = found.sid;
      // Send this number's calls and texts to Repairportal.
      await twilio(accountSid, token, `/IncomingPhoneNumbers/${numberSid}.json`, {
        VoiceUrl: hookUrl("voice"),
        VoiceMethod: "POST",
        StatusCallback: hookUrl("voice/status"),
        StatusCallbackMethod: "POST",
        SmsUrl: hookUrl("sms"),
        SmsMethod: "POST",
      });
    } catch (e) {
      const msg = (e as Error).message;
      return { error: /authenticate/i.test(msg) ? "Twilio didn't accept that Account SID and Auth Token. Copy both again from the Twilio home page." : `Twilio said: ${msg}` };
    }
    authTokenEnc = encrypt(token);
  }

  await prisma.phoneLine.upsert({
    where: { storeId: store.id },
    create: { storeId: store.id, number, numberSid, accountSid, authTokenEnc, ...settings },
    update: { number, numberSid, accountSid, authTokenEnc, ...settings },
  });
  revalidatePath("/app/phone");
  return { ok: credsChanged ? "Connected. Calls and texts to this number now come into Repairportal." : "Saved" };
}

export async function disconnectPhone() {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  await prisma.phoneLine.deleteMany({ where: { storeId: store.id } });
  revalidatePath("/app/phone");
}

/** Send a text from the shop's number (inbox, customer page, ticket page). */
export async function sendTextAction(_: FormState, fd: FormData): Promise<FormState> {
  const { store, user } = await requireStore();
  const line = await prisma.phoneLine.findUnique({ where: { storeId: store.id } });
  if (!line) return { error: "Connect your shop's phone number first (Phone → Setup)." };
  const body = str(fd.get("body"));
  const to = e164(str(fd.get("to")));
  if (!body) return { error: "Type a message." };
  if (to.length < 11) return { error: "This customer has no valid phone number." };
  if (body.length > 1500) return { error: "That message is too long." };

  let ticketId: string | null = null, customerId: string | null = null;
  const tid = str(fd.get("ticketId")), cid = str(fd.get("customerId"));
  if (tid) ticketId = (await prisma.ticket.findFirst({ where: { id: tid, storeId: store.id }, select: { id: true } }))?.id ?? null;
  if (cid) customerId = (await prisma.customer.findFirst({ where: { id: cid, storeId: store.id }, select: { id: true } }))?.id ?? null;

  try {
    await sendText(line, to, body, { ticketId, customerId, author: user.name });
  } catch (e) {
    return { error: `Text not sent: ${(e as Error).message}` };
  }
  if (ticketId) {
    await prisma.ticketEvent.create({ data: { ticketId, author: user.name, text: `Texted customer: “${body.slice(0, 200)}”`, auto: true } });
    const t = await prisma.ticket.findFirst({ where: { id: ticketId }, select: { number: true } });
    if (t) revalidatePath(`/app/tickets/${t.number}`);
  }
  revalidatePath("/app/phone");
  if (customerId) revalidatePath(`/app/customers/${customerId}`);
  return { ok: "Sent" };
}

export async function markCallHandled(fd: FormData) {
  const { store } = await requireStore();
  const id = str(fd.get("id"));
  const undo = fd.get("undo") === "1";
  await prisma.phoneCall.updateMany({ where: { id, storeId: store.id }, data: { handledAt: undo ? null : new Date() } });
  revalidatePath("/app/phone");
}
