import "server-only";
import { prisma } from "@/lib/db";
import { appUrl } from "@/lib/stripe";
import { sendEmail } from "@/lib/notify";
import { textOwner } from "./texts";
import { draftReply } from "./ai";
import { postReply } from "./sources";
import { getReviewSettings, PLATFORMS, sentimentFromStars } from "./settings";

const stars = (n: number) => (n ? `${n}★` : "no-star");

/**
 * Run after a review arrives (from a site, the feedback form, or typed in by staff):
 * AI draft + sentiment, automatic reply when allowed, then owner alert.
 */
export async function processReview(storeId: string, reviewId: string) {
  const review = await prisma.review.findFirst({ where: { id: reviewId, storeId }, include: { store: true } });
  if (!review) return;
  const s = await getReviewSettings(storeId);
  const starSentiment = sentimentFromStars(review.rating, s.negativeMaxStars);
  const canReplyPublicly = review.platform !== "private";

  let draft = null;
  try {
    draft = await draftReply({
      shopName: review.store.name, voice: s.voice, signOff: s.signOff,
      platform: PLATFORMS[review.platform] ?? review.platform, author: review.author, rating: review.rating, text: review.text,
    });
  } catch (e) {
    console.error("[reviews] draft failed", (e as Error).message);
  }
  const siteSentiment = review.sentiment !== "neutral" ? review.sentiment : null; // e.g. Facebook recommend / don't recommend
  const sentiment = starSentiment ?? siteSentiment ?? draft?.sentiment ?? "neutral";
  const summary = draft?.summary || review.text.slice(0, 120);
  let data: { sentiment: string; summary: string; replyDraft?: string; replyState?: string } = { sentiment, summary };
  if (draft && canReplyPublicly && review.replyState === "none") data = { ...data, replyDraft: draft.reply, replyState: "draft" };
  let updated = await prisma.review.update({ where: { id: review.id }, data });

  // Automatic reply: only in auto mode, only for good reviews, never for negative ones.
  if (s.replyMode === "auto" && draft && canReplyPublicly && sentiment !== "negative" && (review.rating || (sentiment === "positive" ? 5 : 0)) >= s.autoMinStars) {
    const r = await postReply(updated, draft.reply);
    if (r.ok) {
      updated = await prisma.review.update({ where: { id: review.id }, data: { replyState: "posted", replyText: draft.reply, repliedBy: "Automatic", repliedAt: new Date(), replyError: "" } });
    }
  }

  await alertOwner(storeId, updated.id);
}

async function alertOwner(storeId: string, reviewId: string) {
  const s = await getReviewSettings(storeId);
  const r = await prisma.review.findFirst({ where: { id: reviewId, storeId }, include: { store: true } });
  if (!r || r.alertedAt || s.alertOn === "off") return;
  if (s.alertOn === "negative" && r.sentiment !== "negative") return;
  if (!s.alertEmail && !s.alertPhone) return;
  const site = PLATFORMS[r.platform] ?? r.platform;
  const link = `${appUrl()}/app/reviews?show=${r.id}`;
  const head = r.platform === "private"
    ? `${r.store.name}: private feedback (${stars(r.rating)}) from ${r.author || "a customer"}`
    : `${r.store.name}: new ${stars(r.rating)} ${site} review from ${r.author || "a customer"}`;
  const sms = `${head}. "${r.summary || r.text.slice(0, 100)}" ${link}`;
  const email = `${head}\n\n${r.text || "(no text)"}\n\n${r.replyState === "draft" ? `Suggested reply:\n${r.replyDraft}\n\n` : ""}Open it: ${link}`;
  const sent = await Promise.all([
    s.alertPhone ? textOwner(storeId, s.alertPhone, sms) : null,
    s.alertEmail ? sendEmail(s.alertEmail, head, email) : null,
  ]);
  if (sent.some((x) => x?.ok)) await prisma.review.update({ where: { id: r.id }, data: { alertedAt: new Date() } });
}
