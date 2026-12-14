import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** Shared Claude client for every module (reviews, phone, finance). */
export const AI_MODEL = process.env.AI_MODEL ?? "claude-sonnet-5-5";
export const AI_FAST_MODEL = process.env.AI_FAST_MODEL ?? "claude-haiku-5-5";

let client: Anthropic | null = null;
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;
export function ai() {
  if (!aiEnabled()) throw new Error("ANTHROPIC_API_KEY is not set");
  return (client ??= new Anthropic());
}
