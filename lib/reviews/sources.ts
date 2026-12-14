import "server-only";
import type { Review } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hasEncryptionKey } from "@/lib/crypto";
import { googleReady, googleReply } from "./google";
import { facebookReady, facebookReply } from "./facebook";

/** Which review sites can be connected, and whether this server has the keys for each. */
export const SOURCES = [
  { key: "google", name: "Google Business Profile", ready: () => googleReady() && hasEncryptionKey(), canReply: true },
  { key: "facebook", name: "Facebook Page", ready: () => facebookReady() && hasEncryptionKey(), canReply: true },
  { key: "yelp", name: "Yelp", ready: () => false, canReply: false },
] as const;

export type PostResult = { ok: true } | { ok: false; notConnected?: boolean; error: string };

/** Publish a reply on the review site, or report notConnected so staff copy it over by hand. */
export async function postReply(review: Review, text: string): Promise<PostResult> {
  if (review.externalId.startsWith("manual_")) return { ok: false, notConnected: true, error: "Added by hand." };
  const src = await prisma.reviewSource.findFirst({ where: { storeId: review.storeId, platform: review.platform, status: "connected" } });
  if (!src) return { ok: false, notConnected: true, error: "This site isn't connected yet." };
  try {
    if (src.platform === "google") await googleReply(src, review.externalId, text);
    else if (src.platform === "facebook") await facebookReply(src, review.externalId, text);
    else return { ok: false, notConnected: true, error: "Replies can't be posted to this site." };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
