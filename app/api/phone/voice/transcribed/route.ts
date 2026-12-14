import { forbidden, readHook } from "@/lib/phone";
import { transcribed } from "@/lib/phoneCalls";

/** Twilio: voicemail transcription is ready. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  await transcribed(hook.line, hook.params);
  return new Response(null, { status: 204 });
}
