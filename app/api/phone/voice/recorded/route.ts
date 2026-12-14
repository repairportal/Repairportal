import { forbidden, readHook } from "@/lib/phone";
import { recorded } from "@/lib/phoneCalls";

/** Twilio: the caller finished leaving a voicemail. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  return recorded(hook.line, hook.params);
}
