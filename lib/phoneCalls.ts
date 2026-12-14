import "server-only";
import type { PhoneCall, PhoneLine } from "@prisma/client";
import { prisma } from "./db";
import { aiCanAnswer, startAi, summarizeAiCall } from "./phoneAi";
import { alertOwner, attr, customerForNumber, hookUrl, numberList, prettyPhone, say, twiml } from "./phone";

/** Who is calling, as the owner would want to read it in an alert. */
export async function callerLabel(call: Pick<PhoneCall, "storeId" | "customerId" | "counterpart">) {
  const c = call.customerId ? await prisma.customer.findFirst({ where: { id: call.customerId, storeId: call.storeId } }) : null;
  return c ? `${c.name} ${prettyPhone(call.counterpart)}` : prettyPhone(call.counterpart);
}

/** A new incoming call: log it, then ring the counter. */
export async function incomingCall(line: PhoneLine, p: Record<string, string>) {
  const from = p.From ?? "";
  const customer = await customerForNumber(line.storeId, from);
  await prisma.phoneCall.upsert({
    where: { sid: p.CallSid },
    create: { storeId: line.storeId, sid: p.CallSid, counterpart: from, customerId: customer?.id ?? null, direction: "in" },
    update: {},
  });
  const ring = numberList(line.ringTo);
  if (!ring.length) return noAnswer(line, p.CallSid);
  // Show the customer's number on staff phones so they know who's calling.
  return twiml(
    `<Dial timeout="${line.ringSeconds}" answerOnBridge="true" callerId="${attr(from || line.number)}" action="${attr(hookUrl("voice/after"))}" method="POST">` +
      ring.map((n) => `<Number>${attr(n)}</Number>`).join("") +
      `</Dial>`,
  );
}

/** After ringing staff: answered, or nobody picked up. */
export async function afterDial(line: PhoneLine, p: Record<string, string>) {
  if (p.DialCallStatus === "completed" || p.DialCallStatus === "answered") {
    await prisma.phoneCall.updateMany({ where: { sid: p.CallSid, storeId: line.storeId }, data: { status: "answered", durationSec: parseInt(p.DialCallDuration ?? "0", 10) || 0 } });
    return twiml("<Hangup/>");
  }
  return noAnswer(line, p.CallSid);
}

/** Nobody answered: the AI receptionist picks up, or the caller leaves a voicemail. */
export async function noAnswer(line: PhoneLine, callSid: string) {
  if (aiCanAnswer(line)) return startAi(line, callSid);
  const store = await prisma.store.findUnique({ where: { id: line.storeId }, select: { name: true } });
  await prisma.phoneCall.updateMany({ where: { sid: callSid, storeId: line.storeId }, data: { status: "missed" } });
  return twiml(
    say(`Thanks for calling ${store?.name ?? "us"}. We can't get to the phone right now. Please leave your name, number and a short message after the tone, and we'll call you back.`) +
      `<Record maxLength="120" playBeep="true" timeout="5" action="${attr(hookUrl("voice/recorded"))}" method="POST" transcribe="true" transcribeCallback="${attr(hookUrl("voice/transcribed"))}"/>` +
      say("We didn't catch a message. Goodbye."),
  );
}

export async function recorded(line: PhoneLine, p: Record<string, string>) {
  const secs = parseInt(p.RecordingDuration ?? "0", 10) || 0;
  if (p.RecordingUrl && secs > 1) {
    const call = await prisma.phoneCall.findUnique({ where: { sid: p.CallSid } });
    if (call && call.storeId === line.storeId) {
      await prisma.phoneCall.update({ where: { id: call.id }, data: { status: "voicemail", recordingUrl: p.RecordingUrl } });
      await alertOwner(line, `New voicemail (${secs}s) from ${await callerLabel(call)}. Listen in Repairportal → Phone → Calls.`);
    }
  }
  return twiml(say("Thanks, we got your message. Goodbye.") + "<Hangup/>");
}

export async function transcribed(line: PhoneLine, p: Record<string, string>) {
  if (p.TranscriptionText)
    await prisma.phoneCall.updateMany({ where: { sid: p.CallSid, storeId: line.storeId }, data: { messageTaken: p.TranscriptionText.slice(0, 2000) } });
}

/** Call finished. Missed calls with no voicemail get an alert here, so the owner hears about every one. */
export async function callEnded(line: PhoneLine, p: Record<string, string>) {
  if (p.CallStatus !== "completed" && p.CallStatus !== "no-answer" && p.CallStatus !== "busy" && p.CallStatus !== "failed" && p.CallStatus !== "canceled") return;
  const call = await prisma.phoneCall.findUnique({ where: { sid: p.CallSid } });
  if (!call || call.storeId !== line.storeId || call.endedAt) return;
  const status = call.status === "ringing" ? "missed" : call.status;
  await prisma.phoneCall.update({
    where: { id: call.id },
    data: { status, endedAt: new Date(), durationSec: call.durationSec || parseInt(p.CallDuration ?? "0", 10) || 0 },
  });
  if (status === "missed") await alertOwner(line, `Missed call from ${await callerLabel(call)}. No message left.`);
  if (status === "ai") {
    const summary = await summarizeAiCall(call);
    if (summary) await prisma.phoneCall.update({ where: { id: call.id }, data: { summary } });
    const parts = [`AI answered a call from ${await callerLabel(call)}.`, summary, call.messageTaken ? `Message: ${call.messageTaken}` : ""];
    await alertOwner(line, parts.filter(Boolean).join(" "));
  }
  return call;
}
