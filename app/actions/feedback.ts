"use server";
import { prisma } from "@/lib/db";
import { int, str } from "@/lib/format";
import { processReview } from "@/lib/reviews/process";
import type { FormState } from "./auth";

/** Public: a customer answers a "how did we do?" link. The token is the only key. */
export async function submitFeedback(_: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd.get("token"));
  const rating = Math.min(5, Math.max(1, int(fd.get("rating"), 0)));
  if (!int(fd.get("rating"), 0)) return { error: "Tap a star rating first." };
  const req = await prisma.reviewRequest.findUnique({ where: { token }, include: { store: true } });
  if (!req) return { error: "This link has expired." };
  if (req.status === "answered") return { ok: "thanks" };
  const feedback = str(fd.get("feedback")).slice(0, 3000);
  const done = await prisma.reviewRequest.updateMany({ where: { id: req.id, status: { not: "answered" } }, data: { status: "answered", rating, feedback, respondedAt: new Date() } });
  if (!done.count) return { ok: "thanks" };
  const customer = req.customerId ? await prisma.customer.findFirst({ where: { id: req.customerId, storeId: req.storeId } }) : null;
  const r = await prisma.review.create({
    data: { storeId: req.storeId, platform: "private", externalId: req.id, author: customer?.name ?? "", rating, text: feedback, customerId: req.customerId, ticketId: req.ticketId, replyState: "none" },
  });
  await processReview(req.storeId, r.id);
  return { ok: "thanks" };
}
