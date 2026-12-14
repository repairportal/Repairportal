import { forbidden, readHook } from "@/lib/phone";
import { afterDial } from "@/lib/phoneCalls";

/** Twilio: ringing staff finished (answered or not). */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  return afterDial(hook.line, hook.params);
}
