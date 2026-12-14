import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { lineToken } from "@/lib/phone";

/** Play a voicemail. Twilio recordings need the store's credentials, so we fetch it for signed-in staff. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSession();
  if (!ctx) return new Response("Sign in", { status: 401 });
  const { id } = await params;
  const call = await prisma.phoneCall.findFirst({ where: { id, storeId: ctx.store.id } });
  const line = await prisma.phoneLine.findUnique({ where: { storeId: ctx.store.id } });
  if (!call?.recordingUrl || !line || !call.recordingUrl.startsWith("https://api.twilio.com/")) return new Response("Not found", { status: 404 });
  const r = await fetch(call.recordingUrl + ".mp3", {
    headers: { Authorization: "Basic " + Buffer.from(`${line.accountSid}:${lineToken(line)}`).toString("base64") },
  });
  if (!r.ok || !r.body) return new Response("Recording unavailable", { status: 502 });
  return new Response(r.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=3600" } });
}
