import { forbidden, readHook } from "@/lib/phone";
import { incomingCall } from "@/lib/phoneCalls";

/** Twilio: a call is coming in to the shop's number. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  return incomingCall(hook.line, hook.params);
}
