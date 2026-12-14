import "server-only";
import type { Review } from "@prisma/client";
import { prisma } from "@/lib/db";

/** Which review sites can be connected, and whether this server has the keys for each. */
export const SOURCES = [
  { key: "google", name: "Google Business Profile", ready: () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET), canReply: true },
  { key: "facebook", name: "Facebook Page", ready: () => !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET), canReply: true },
  { key: "yelp", name: "Yelp", ready: () => false, canReply: false },
] as const;

export type PostResult = { ok: true } | { ok: false; notConnected?: boolean; error: string };

/**
 * Publish a reply on the review site. Sites are wired in one by one as their API access is approved;
 * until then this reports notConnected and staff copy the reply onto the site themselves.
 */
export async function postReply(review: Review, _text: string): Promise<PostResult> {
  const src = await prisma.reviewSource.findFirst({ where: { storeId: review.storeId, platform: review.platform, status: "connected" } });
  if (!src) return { ok: false, notConnected: true, error: "This site isn't connected yet." };
  return { ok: false, notConnected: true, error: "Posting to this site is coming soon." };
}
