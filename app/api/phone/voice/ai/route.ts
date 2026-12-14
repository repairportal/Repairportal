import { forbidden, readHook } from "@/lib/phone";
import { aiTurn } from "@/lib/phoneAi";

export const maxDuration = 30;

/** Twilio: the caller said something to the AI receptionist. */
export async function POST(req: Request) {
  const hook = await readHook(req, "To");
  if (!hook) return forbidden();
  return aiTurn(hook.line, hook.params);
}
