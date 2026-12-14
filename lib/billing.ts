import type { Store } from "@prisma/client";
import { planOf, type Feature } from "./plans";

type BillingFields = Pick<Store, "plan" | "subStatus" | "trialEndsAt">;

export const trialOver = (s: BillingFields) => s.subStatus === "TRIALING" && s.trialEndsAt.getTime() <= Date.now();

/**
 * Whether the shop can add or change anything. A shop is read-only when its free trial ended
 * without a plan, or its subscription was canceled / left unpaid. A failed payment (PAST_DUE)
 * keeps working while Stripe retries the card, with a banner asking the owner to update it.
 */
export const canWrite = (s: BillingFields) => s.subStatus === "ACTIVE" || s.subStatus === "PAST_DUE" || (s.subStatus === "TRIALING" && !trialOver(s));

/** Plan-gated modules. Trials get every module so shops can try everything. */
export function hasFeature(s: BillingFields, f: Feature) {
  if (s.subStatus === "TRIALING") return true;
  return planOf(s.plan).modules.includes(f);
}

/** Staff limit for the plan (null = unlimited). Trials use the limit of the plan they picked at signup. */
export const staffLimit = (s: BillingFields) => planOf(s.plan).maxStaff;
