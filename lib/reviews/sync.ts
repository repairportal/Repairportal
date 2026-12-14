import "server-only";
import type { ReviewSource } from "@prisma/client";
import { prisma } from "@/lib/db";
import { googleReviews, type SiteReview } from "./google";
import { facebookReviews } from "./facebook";
import { processReview } from "./process";
import { getReviewSettings, sentimentFromStars } from "./settings";

/** Most AI drafts written per sync, so a first sync of a shop with hundreds of reviews stays quick and cheap. */
const MAX_DRAFTS = 15;
const OLD = 3 * 864e5;

export async function syncSource(src: ReviewSource) {
  let site: SiteReview[];
  try {
    site = src.platform === "google" ? await googleReviews(src) : src.platform === "facebook" ? await facebookReviews(src) : [];
  } catch (e) {
    await prisma.reviewSource.update({ where: { id: src.id }, data: { lastError: (e as Error).message.slice(0, 300) } });
    return { added: 0, error: (e as Error).message };
  }
  const first = !src.lastSyncAt;
  const settings = await getReviewSettings(src.storeId);
  const known = new Map(
    (await prisma.review.findMany({ where: { storeId: src.storeId, platform: src.platform, externalId: { in: site.map((r) => r.externalId) } }, select: { id: true, externalId: true, replyState: true } }))
      .map((r) => [r.externalId, r]),
  );
  const fresh: string[] = [];
  for (const r of site) {
    const k = known.get(r.externalId);
    if (k) {
      // Picked up a reply someone made directly on the site.
      if (r.reply && !["posted", "copied"].includes(k.replyState))
        await prisma.review.update({ where: { id: k.id }, data: { replyState: "posted", replyText: r.reply, repliedBy: "On the site", repliedAt: r.repliedAt ?? new Date() } });
      continue;
    }
    const old = Date.now() - r.postedAt.getTime() > OLD;
    const created = await prisma.review.create({
      data: {
        storeId: src.storeId, platform: src.platform, externalId: r.externalId, author: r.author.slice(0, 80), rating: r.rating, text: r.text.slice(0, 5000), url: r.url, postedAt: r.postedAt,
        sentiment: sentimentFromStars(r.rating, settings.negativeMaxStars) ?? r.sentiment ?? "neutral",
        ...(r.reply ? { replyState: "posted", replyText: r.reply, repliedBy: "On the site", repliedAt: r.repliedAt } : {}),
        // Don't text the owner about years-old reviews on the first sync.
        ...(first && old ? { alertedAt: new Date() } : {}),
      },
    }).catch(() => null);
    if (created && !r.reply) fresh.push(created.id);
  }
  await prisma.reviewSource.update({ where: { id: src.id }, data: { lastSyncAt: new Date(), lastError: "" } });
  for (const id of fresh.slice(0, MAX_DRAFTS)) await processReview(src.storeId, id).catch((e) => console.error("[reviews] process", (e as Error).message));
  return { added: fresh.length };
}

/** Sync one shop's connected sites, or every shop's. Skips sites synced in the last `minMinutes`. */
export async function syncAll(storeId?: string, minMinutes = 0) {
  const sources = await prisma.reviewSource.findMany({
    where: { status: "connected", ...(storeId ? { storeId } : {}), ...(minMinutes ? { OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: new Date(Date.now() - minMinutes * 60_000) } }] } : {}) },
  });
  let added = 0;
  for (const s of sources) added += (await syncSource(s)).added;
  return { sources: sources.length, added };
}
