import "server-only";
import type { ReviewSource } from "@prisma/client";
import { decrypt } from "@/lib/crypto";
import { redirectUri } from "./oauth";
import type { SiteReview } from "./google";

/**
 * Facebook Page recommendations. Needs FACEBOOK_APP_ID / FACEBOOK_APP_SECRET from a Meta app that passed
 * App Review for pages_show_list, pages_read_user_content and pages_manage_engagement.
 */
const V = process.env.FACEBOOK_GRAPH_VERSION ?? "v26.0";
const G = `https://graph.facebook.com/${V}`;
const SCOPES = "pages_show_list,pages_read_user_content,pages_manage_engagement";

export const facebookReady = () => !!(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);

export function facebookAuthUrl(state: string) {
  const q = new URLSearchParams({ client_id: process.env.FACEBOOK_APP_ID!, redirect_uri: redirectUri("facebook"), state, scope: SCOPES, response_type: "code" });
  return `https://www.facebook.com/${V}/dialog/oauth?${q}`;
}

async function fget<T>(url: string): Promise<T> {
  const r = await fetch(url);
  const j = (await r.json()) as T & { error?: { message?: string } };
  if (!r.ok) throw new Error(`Facebook returned ${r.status}: ${j.error?.message ?? ""}`.trim());
  return j;
}

/** Code -> long-lived user token. Page tokens fetched with it don't expire. */
export async function facebookExchange(code: string) {
  const app = { client_id: process.env.FACEBOOK_APP_ID!, client_secret: process.env.FACEBOOK_APP_SECRET! };
  const short = await fget<{ access_token: string }>(`${G}/oauth/access_token?${new URLSearchParams({ ...app, redirect_uri: redirectUri("facebook"), code })}`);
  const long = await fget<{ access_token: string }>(`${G}/oauth/access_token?${new URLSearchParams({ ...app, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token })}`);
  return long.access_token;
}

export async function facebookPages(userToken: string) {
  const res = await fget<{ data?: { id: string; name: string; access_token: string }[] }>(`${G}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token", limit: "100", access_token: userToken })}`);
  return res.data ?? [];
}

type Rec = { created_time: string; recommendation_type?: string; review_text?: string; rating?: number; reviewer?: { name?: string }; open_graph_story?: { id: string; comments?: { data?: { from?: { id: string }; message: string; created_time: string }[] } } };

export async function facebookReviews(src: ReviewSource, max = 200): Promise<SiteReview[]> {
  const token = decrypt(src.accessEnc);
  const out: SiteReview[] = [];
  let url: string | undefined = `${G}/${src.externalId}/ratings?${new URLSearchParams({
    fields: "created_time,recommendation_type,review_text,rating,reviewer{name},open_graph_story{id,comments{from,message,created_time}}", limit: "50", access_token: token,
  })}`;
  while (url && out.length < max) {
    const res: { data?: Rec[]; paging?: { next?: string } } = await fget(url);
    for (const r of res.data ?? []) {
      if (!r.open_graph_story?.id) continue;
      const mine = r.open_graph_story.comments?.data?.find((c) => c.from?.id === src.externalId);
      out.push({
        externalId: r.open_graph_story.id, author: r.reviewer?.name ?? "", rating: r.rating ?? 0, text: r.review_text ?? "",
        url: `https://www.facebook.com/${r.open_graph_story.id}`, postedAt: new Date(r.created_time),
        sentiment: r.recommendation_type === "negative" ? "negative" : r.recommendation_type === "positive" ? "positive" : undefined,
        reply: mine?.message, repliedAt: mine ? new Date(mine.created_time) : undefined,
      });
    }
    url = res.paging?.next;
  }
  return out;
}

export async function facebookReply(src: ReviewSource, storyId: string, text: string) {
  const r = await fetch(`${G}/${storyId}/comments`, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ message: text, access_token: decrypt(src.accessEnc) }),
  });
  if (!r.ok) throw new Error(`Facebook didn't accept the reply (${r.status})`);
}
