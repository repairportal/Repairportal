import "server-only";
import type { ReviewSource } from "@prisma/client";
import { prisma } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { redirectUri } from "./oauth";

/**
 * Google Business Profile. Needs GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET from a Cloud project that Google
 * has approved for Business Profile API access. Reviews use the stable v4.9 endpoints.
 */
const SCOPE = "https://www.googleapis.com/auth/business.manage";
const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export const googleReady = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export function googleAuthUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri("google"), response_type: "code",
    scope: SCOPE, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function tokenCall(body: Record<string, string>) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }),
  });
  const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google sign-in failed (${j.error ?? r.status})`);
  return j;
}

export async function googleExchange(code: string) {
  const j = await tokenCall({ code, grant_type: "authorization_code", redirect_uri: redirectUri("google") });
  return { access: j.access_token!, refresh: j.refresh_token ?? "", expiresAt: new Date(Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000) };
}

/** A valid access token for a saved connection, refreshing it when needed. */
export async function googleToken(src: ReviewSource) {
  if (src.accessEnc && src.expiresAt && src.expiresAt > new Date()) return decrypt(src.accessEnc);
  if (!src.refreshEnc) throw new Error("Google connection expired. Connect it again.");
  const j = await tokenCall({ refresh_token: decrypt(src.refreshEnc), grant_type: "refresh_token" });
  await prisma.reviewSource.update({ where: { id: src.id }, data: { accessEnc: encrypt(j.access_token!), expiresAt: new Date(Date.now() + (j.expires_in ?? 3600) * 1000 - 60_000) } });
  return j.access_token!;
}

async function gget<T>(token: string, url: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Google returned ${r.status}${r.status === 403 ? " (API access not approved yet?)" : ""}`);
  return (await r.json()) as T;
}

/** Every location the signed-in Google user manages, as "accounts/A/locations/L". */
export async function googleLocations(token: string) {
  const out: { id: string; name: string; address: string }[] = [];
  const accts = await gget<{ accounts?: { name: string }[] }>(token, "https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20");
  for (const a of accts.accounts ?? []) {
    let pageToken = "";
    do {
      const q = new URLSearchParams({ readMask: "name,title,storefrontAddress", pageSize: "100", ...(pageToken ? { pageToken } : {}) });
      const res = await gget<{ locations?: { name: string; title?: string; storefrontAddress?: { addressLines?: string[]; locality?: string } }[]; nextPageToken?: string }>(
        token, `https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?${q}`);
      for (const l of res.locations ?? []) {
        out.push({ id: `${a.name}/${l.name}`, name: l.title ?? l.name, address: [...(l.storefrontAddress?.addressLines ?? []), l.storefrontAddress?.locality].filter(Boolean).join(", ") });
      }
      pageToken = res.nextPageToken ?? "";
    } while (pageToken && out.length < 500);
  }
  return out;
}

export type SiteReview = { externalId: string; author: string; rating: number; text: string; url: string; postedAt: Date; reply?: string; repliedAt?: Date; sentiment?: string };

/** Newest reviews first; stops after `max`. Google review comments can include "(Translated by Google)"; kept as is. */
export async function googleReviews(src: ReviewSource, max = 200): Promise<SiteReview[]> {
  const token = await googleToken(src);
  const out: SiteReview[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({ pageSize: "50", orderBy: "updateTime desc", ...(pageToken ? { pageToken } : {}) });
    const res = await gget<{ reviews?: { name: string; reviewer?: { displayName?: string }; starRating?: string; comment?: string; createTime: string; reviewReply?: { comment: string; updateTime: string } }[]; nextPageToken?: string }>(
      token, `https://mybusiness.googleapis.com/v4/${src.externalId}/reviews?${q}`);
    for (const r of res.reviews ?? []) {
      out.push({
        externalId: r.name, author: r.reviewer?.displayName ?? "", rating: STARS[r.starRating ?? ""] ?? 0, text: r.comment ?? "", url: "", postedAt: new Date(r.createTime),
        reply: r.reviewReply?.comment, repliedAt: r.reviewReply ? new Date(r.reviewReply.updateTime) : undefined,
      });
    }
    pageToken = res.nextPageToken ?? "";
  } while (pageToken && out.length < max);
  return out;
}

export async function googleReply(src: ReviewSource, reviewName: string, text: string) {
  const token = await googleToken(src);
  const r = await fetch(`https://mybusiness.googleapis.com/v4/${reviewName}/reply`, {
    method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ comment: text }),
  });
  if (!r.ok) throw new Error(`Google didn't accept the reply (${r.status})`);
}
