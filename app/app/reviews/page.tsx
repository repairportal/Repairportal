import Link from "next/link";
import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { aiEnabled } from "@/lib/ai";
import { emailEnabled, smsEnabled } from "@/lib/notify";
import { getReviewSettings, PLATFORMS } from "@/lib/reviews/settings";
import { SOURCES } from "@/lib/reviews/sources";
import { sweepReviewRequests } from "@/lib/reviews/requests";
import { syncAll } from "@/lib/reviews/sync";
import { canTextCustomers } from "@/lib/reviews/texts";
import { approveReply, deleteReview, disconnectSource, regenerateReply, saveDraft, setReplyState, syncNow } from "@/app/actions/reviews";
import { AddReviewForm, CopyButton } from "@/components/ReviewForms";

export const metadata = { title: "Reviews" };
const DAY = 864e5;
const CONNECT_MSG: Record<string, string> = {
  done: "Connected. Your reviews are being brought in now; refresh in a minute.",
  expired: "That sign-in took too long or was opened in another browser. Please try again.",
  cancelled: "Connecting was cancelled.",
  failed: "The site didn't accept the sign-in. Please try again, using the account that owns your business profile.",
  unavailable: "That site can't be connected yet.",
};
const TABS = [
  ["todo", "Needs a reply"],
  ["negative", "Negative"],
  ["private", "Private feedback"],
  ["all", "All"],
] as const;
const STATE: Record<string, [string, string]> = {
  none: ["No reply yet", "#8a94a6"], draft: ["Reply ready to approve", "#e8a317"], posted: ["Replied", "#1f9d55"],
  copied: ["Approved, paste it on the site", "#1f9d55"], skipped: ["No reply needed", "#8a94a6"], failed: ["Reply failed", "#d64545"],
};
const Stars = ({ n }: { n: number }) =>
  n ? <span aria-label={`${n} of 5 stars`} style={{ color: "#f5a623", letterSpacing: 1 }}>{"★".repeat(n)}<span style={{ color: "var(--line)" }}>{"★".repeat(5 - n)}</span></span> : <span className="small mut">No stars</span>;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ tab?: string; show?: string; connect?: string }> }) {
  const { store, role } = await requireStore();
  const { tab = "todo", show, connect } = await searchParams;
  const s = await getReviewSettings(store.id);
  after(() => syncAll(store.id, 15).catch((e) => console.error("[reviews] sync", (e as Error).message)));
  if (s.requestOn) after(() => sweepReviewRequests(store.id).catch((e) => console.error("[reviews] sweep", (e as Error).message)));

  const where: Prisma.ReviewWhereInput = { storeId: store.id };
  if (show) where.id = show;
  else if (tab === "todo") Object.assign(where, { replyState: { in: ["none", "draft", "failed"] }, platform: { not: "private" } });
  else if (tab === "negative") where.sentiment = "negative";
  else if (tab === "private") where.platform = "private";

  const since = new Date(Date.now() - 30 * DAY);
  const [reviews, recent, waiting, sources, asked] = await Promise.all([
    prisma.review.findMany({ where, orderBy: { postedAt: "desc" }, take: 100 }),
    prisma.review.findMany({ where: { storeId: store.id, postedAt: { gte: since } }, select: { rating: true, sentiment: true, platform: true } }),
    prisma.review.count({ where: { storeId: store.id, replyState: { in: ["none", "draft", "failed"] }, platform: { not: "private" } } }),
    prisma.reviewSource.findMany({ where: { storeId: store.id } }),
    prisma.reviewRequest.count({ where: { storeId: store.id, status: { in: ["sent", "answered"] }, createdAt: { gte: since } } }),
  ]);
  const rated = recent.filter((r) => r.rating);
  const avg = rated.length ? (rated.reduce((a, r) => a + r.rating, 0) / rated.length).toFixed(1) : "–";
  const neg = recent.filter((r) => r.sentiment === "negative").length;
  const manage = canManage(role);
  const hasLine = await canTextCustomers(store.id);

  return (
    <div className="grid" style={{ maxWidth: 1000 }}>
      <div className="row"><h1>Reviews</h1><span className="sp" />{manage && <Link className="btn" href="/app/reviews/settings">Review settings</Link>}</div>

      <div className="kpis">
        <div className="kpi"><span>Average rating, 30 days</span><b>{avg}</b></div>
        <div className="kpi"><span>New reviews, 30 days</span><b>{recent.filter((r) => r.platform !== "private").length}</b></div>
        <div className={"kpi" + (waiting ? " hot" : "")}><span>Waiting for a reply</span><b>{waiting}</b></div>
        <div className="kpi"><span>Negative, 30 days</span><b style={neg ? { color: "var(--bad)" } : undefined}>{neg}</b></div>
        <div className="kpi"><span>Customers asked, 30 days</span><b>{asked}</b></div>
      </div>

      {connect && CONNECT_MSG[connect] && <p className={connect === "done" ? "card" : "warn"} style={{ margin: 0 }}>{CONNECT_MSG[connect]}</p>}
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Review sites</h2><span className="sp" />{sources.some((x) => x.status === "connected") && <form action={syncNow}><button className="sm">Check for new reviews</button></form>}</div>
        <div className="grid g3" style={{ marginTop: 10 }}>
          {SOURCES.map((src) => {
            const c = sources.find((x) => x.platform === src.key);
            const owner = src.key === "google" ? "Google" : "Facebook";
            return (
              <div key={src.key} className="grid" style={{ gap: 6, alignContent: "start" }}>
                <b>{src.name}</b>
                {c?.status === "connected" ? (
                  <>
                    <span className="small" style={{ color: "var(--good)" }}>Connected{c.displayName ? `: ${c.displayName}` : ""}</span>
                    <span className="small mut">{c.lastSyncAt ? `Last checked ${fmtDateTime(c.lastSyncAt)}` : "Checking for reviews…"}</span>
                    {c.lastError && <span className="small err">{c.lastError}</span>}
                    {manage && <form action={disconnectSource}><input type="hidden" name="platform" value={src.key} /><button className="sm ghost danger">Disconnect</button></form>}
                  </>
                ) : c?.status === "needs_location" && manage ? (
                  <Link className="btn sm" href={`/app/reviews/connect/${src.key}`}>Finish connecting</Link>
                ) : src.key === "yelp" ? (
                  <span className="small mut">Yelp doesn&apos;t let other apps reply. Paste Yelp reviews below to get a reply written.</span>
                ) : src.ready() ? (
                  manage ? <a className="btn sm pri" href={`/api/reviews/${src.key}/connect`}>Connect {owner}</a> : <span className="small mut">Ask the owner to connect it.</span>
                ) : (
                  <span className="small mut">Not connected yet. Waiting for approval from {owner}.</span>
                )}
              </div>
            );
          })}
        </div>
        {!aiEnabled() && <p className="warn" style={{ marginTop: 12 }}>AI replies are not switched on yet. Reviews still come in, but replies have to be written by hand.</p>}
        {s.alertOn !== "off" && !emailEnabled() && !smsEnabled() && !hasLine && <p className="small mut" style={{ marginBottom: 0 }}>Owner alerts will start once text or email sending is set up.</p>}
      </div>

      <details className="card">
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Add a review by hand</summary>
        <p className="small mut">For Yelp reviews, or to try the reply writer before your Google account is connected.</p>
        <AddReviewForm />
      </details>

      <div className="row">
        <nav className="tabs" aria-label="Filter reviews">
          {TABS.map(([k, label]) => <Link key={k} href={`/app/reviews?tab=${k}`} className={!show && tab === k ? "on" : ""}>{label}</Link>)}
        </nav>
        {show && <Link href="/app/reviews" className="small">Show all reviews</Link>}
      </div>

      {reviews.length === 0 && <div className="card empty">{tab === "todo" ? "You're all caught up. New reviews will show up here." : "Nothing here yet."}</div>}

      {reviews.map((r) => {
        const [label, color] = STATE[r.replyState] ?? STATE.none;
        const priv = r.platform === "private";
        const open = ["none", "draft", "failed"].includes(r.replyState);
        return (
          <article key={r.id} className="card grid" style={{ gap: 10, borderLeft: r.sentiment === "negative" ? "4px solid var(--bad)" : undefined }}>
            <div className="row">
              <b>{r.author || "Customer"}</b>
              <Stars n={r.rating} />
              <span className="small mut">{PLATFORMS[r.platform] ?? r.platform} · {fmtDateTime(r.postedAt)}</span>
              <span className="sp" />
              {!priv && <span className="badge" style={{ ["--c" as string]: color }}>{label}</span>}
            </div>
            {r.text ? <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.text}</p> : <p className="small mut" style={{ margin: 0 }}>Rating only, no text.</p>}
            {r.url && <a className="small" href={r.url} target="_blank" rel="noopener noreferrer">Open on {PLATFORMS[r.platform] ?? "site"}</a>}
            {priv && <p className="small mut" style={{ margin: 0 }}>Private feedback from your &quot;How did we do?&quot; message. Only you can see it.</p>}
            {r.replyError && <p className="err" style={{ margin: 0 }}>{r.replyError}</p>}

            {!priv && open && (
              <form className="grid" style={{ gap: 8 }}>
                <input type="hidden" name="id" value={r.id} />
                <label>Reply<textarea name="text" rows={4} defaultValue={r.replyDraft} placeholder={aiEnabled() ? "Tap Write a reply" : "Write your reply"} /></label>
                <div className="row">
                  <button className="pri sm" formAction={approveReply}>{sources.some((x) => x.platform === r.platform && x.status === "connected") ? "Approve and post" : "Approve"}</button>
                  <button className="sm" formAction={saveDraft}>Save</button>
                  {aiEnabled() && <button className="sm" formAction={regenerateReply}>{r.replyDraft ? "Write a new one" : "Write a reply"}</button>}
                  <span className="sp" />
                  <button className="sm ghost" formAction={setReplyState} name="state" value="skipped">No reply needed</button>
                  {manage && r.externalId.startsWith("manual_") && <button className="sm ghost danger" formAction={deleteReview}>Delete</button>}
                </div>
              </form>
            )}
            {!priv && (r.replyState === "posted" || r.replyState === "copied") && (
              <div className="grid" style={{ gap: 6, background: "var(--card2)", borderRadius: 8, padding: 10 }}>
                <span className="small mut">Your reply{r.repliedBy ? ` · ${r.repliedBy}` : ""}{r.repliedAt ? ` · ${fmtDateTime(r.repliedAt)}` : ""}</span>
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{r.replyText}</p>
                {r.replyState === "copied" && (
                  <div className="row"><span className="small mut">Paste it on {PLATFORMS[r.platform] ?? "the site"} to publish it.</span><span className="sp" /><CopyButton text={r.replyText} />{r.url && <a className="btn sm" href={r.url} target="_blank" rel="noopener noreferrer">Open review</a>}</div>
                )}
              </div>
            )}
            {!priv && r.replyState === "skipped" && (
              <form><input type="hidden" name="id" value={r.id} /><button className="sm ghost" formAction={setReplyState} name="state" value="draft">Reply after all</button></form>
            )}
          </article>
        );
      })}
    </div>
  );
}
