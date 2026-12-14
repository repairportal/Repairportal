import { forbidden, readHook } from "@/lib/phone";
import { callEnded } from "@/lib/phoneCalls";

/** Twilio: the call ended. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  await callEnded(hook.line, hook.params);
  return new Response(null, { status: 204 });
}
