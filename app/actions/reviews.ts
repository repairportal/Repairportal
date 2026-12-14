"use server";
import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { decrypt, encrypt } from "@/lib/crypto";
import { googleLocations, googleToken } from "@/lib/reviews/google";
import { facebookPages } from "@/lib/reviews/facebook";
import { syncAll } from "@/lib/reviews/sync";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { int, str } from "@/lib/format";
import { sendEmail } from "@/lib/notify";
import { textOwner } from "@/lib/reviews/texts";
import { draftReply } from "@/lib/reviews/ai";
import { processReview } from "@/lib/reviews/process";
import { postReply } from "@/lib/reviews/sources";
import { getReviewSettings, PLATFORMS } from "@/lib/reviews/settings";
import type { FormState } from "./auth";

const PATH = "/app/reviews";
const pick = <T extends string>(v: string, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const url = (v: string) => (v && /^https?:\/\//i.test(v) ? v.slice(0, 500) : "");

async function ownReview(storeId: string, id: string) {
  const r = await prisma.review.findFirst({ where: { id, storeId } });
  if (!r) throw new Error("Review not found");
  return r;
}

export async function saveReviewSettings(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only an owner or manager can change these settings." };
  const alertEmail = str(fd.get("alertEmail"));
  if (alertEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alertEmail)) return { error: "That alert email doesn't look right." };
  const data = {
    replyMode: pick(str(fd.get("replyMode")), ["approve", "auto"] as const, "approve"),
    autoMinStars: Math.min(5, Math.max(4, int(fd.get("autoMinStars"), 4))),
    voice: str(fd.get("voice")).slice(0, 600),
    signOff: str(fd.get("signOff")).slice(0, 120),
    alertEmail,
    alertPhone: str(fd.get("alertPhone")).slice(0, 30),
    alertOn: pick(str(fd.get("alertOn")), ["all", "negative", "off"] as const, "negative"),
    negativeMaxStars: Math.min(4, Math.max(1, int(fd.get("negativeMaxStars"), 3))),
    requestOn: fd.get("requestOn") === "on",
    requestDelayHours: Math.min(72, Math.max(0, int(fd.get("requestDelayHours"), 2))),
    requestChannel: pick(str(fd.get("requestChannel")), ["sms", "email", "both"] as const, "sms"),
    googleReviewUrl: url(str(fd.get("googleReviewUrl"))),
    yelpUrl: url(str(fd.get("yelpUrl"))),
    facebookUrl: url(str(fd.get("facebookUrl"))),
  };
  await prisma.reviewSettings.upsert({ where: { storeId: store.id }, create: { storeId: store.id, ...data }, update: data });
  revalidatePath(PATH, "layout");
  return { ok: "Saved" };
}

export async function sendTestAlert(_: FormState, _fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only an owner or manager can do this." };
  const s = await getReviewSettings(store.id);
  if (!s.alertEmail && !s.alertPhone) return { error: "Save an email or mobile number for alerts first." };
  const msg = `${store.name}: this is a test review alert from Repairportal.`;
  const res = await Promise.all([s.alertPhone ? textOwner(store.id, s.alertPhone, msg) : null, s.alertEmail ? sendEmail(s.alertEmail, "Test review alert", msg) : null]);
  const errs = res.flatMap((r) => (r && !r.ok ? [r.error] : []));
  return errs.length ? { error: errs.join(" ") } : { ok: "Test alert sent." };
}

/** Staff type in (or paste) a review, e.g. from Yelp, or to try the AI before a site is connected. */
export async function addReview(_: FormState, fd: FormData): Promise<FormState> {
  const { store } = await requireStore();
  const text = str(fd.get("text")).slice(0, 5000);
  const rating = Math.min(5, Math.max(0, int(fd.get("rating"), 0)));
  if (!text && !rating) return { error: "Add the review text or a star rating." };
  const platform = pick(str(fd.get("platform")), ["google", "yelp", "facebook", "manual"] as const, "manual");
  const r = await prisma.review.create({
    data: { storeId: store.id, platform, externalId: "manual_" + randomBytes(9).toString("base64url"), author: str(fd.get("author")).slice(0, 80), rating, text, url: url(str(fd.get("url"))) },
  });
  await processReview(store.id, r.id);
  revalidatePath(PATH);
  return { ok: "Review added." };
}

export async function saveDraft(fd: FormData) {
  const { store } = await requireStore();
  const r = await ownReview(store.id, str(fd.get("id")));
  await prisma.review.update({ where: { id: r.id }, data: { replyDraft: str(fd.get("text")).slice(0, 4000), replyState: r.replyState === "none" || r.replyState === "skipped" ? "draft" : r.replyState } });
  revalidatePath(PATH);
}

export async function approveReply(fd: FormData) {
  const { store, user } = await requireStore();
  const r = await ownReview(store.id, str(fd.get("id")));
  const text = str(fd.get("text")).slice(0, 4000);
  if (!text || r.platform === "private") return;
  const res = await postReply(r, text);
  await prisma.review.update({
    where: { id: r.id },
    data: res.ok
      ? { replyState: "posted", replyText: text, replyDraft: text, repliedBy: user.name, repliedAt: new Date(), replyError: "" }
      : res.notConnected
        ? { replyState: "copied", replyText: text, replyDraft: text, repliedBy: user.name, repliedAt: new Date(), replyError: "" }
        : { replyState: "failed", replyDraft: text, replyError: res.error },
  });
  revalidatePath(PATH);
}

export async function regenerateReply(fd: FormData) {
  const { store } = await requireStore();
  const r = await ownReview(store.id, str(fd.get("id")));
  const s = await getReviewSettings(store.id);
  const d = await draftReply({ shopName: store.name, voice: s.voice, signOff: s.signOff, platform: PLATFORMS[r.platform] ?? r.platform, author: r.author, rating: r.rating, text: r.text }).catch(() => null);
  if (d) await prisma.review.update({ where: { id: r.id }, data: { replyDraft: d.reply, replyState: r.replyState === "posted" || r.replyState === "copied" ? r.replyState : "draft" } });
  revalidatePath(PATH);
}

export async function setReplyState(fd: FormData) {
  const { store } = await requireStore();
  const r = await ownReview(store.id, str(fd.get("id")));
  const state = pick(str(fd.get("state")), ["skipped", "draft"] as const, "draft");
  await prisma.review.update({ where: { id: r.id }, data: { replyState: state } });
  revalidatePath(PATH);
}

export async function deleteReview(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  const r = await ownReview(store.id, str(fd.get("id")));
  if (r.platform !== "manual" && !r.externalId.startsWith("manual_")) return; // only hand-entered reviews
  await prisma.review.delete({ where: { id: r.id } });
  revalidatePath(PATH);
}

/* ---------- connected sites ---------- */
export async function chooseLocation(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  const platform = pick(str(fd.get("platform")), ["google", "facebook"] as const, "google");
  const id = str(fd.get("locationId"));
  const src = await prisma.reviewSource.findFirst({ where: { storeId: store.id, platform } });
  if (!src || !id) return;
  if (platform === "google") {
    const locs = await googleLocations(await googleToken(src));
    const loc = locs.find((l) => l.id === id);
    if (!loc) return;
    await prisma.reviewSource.update({ where: { id: src.id }, data: { externalId: loc.id, displayName: loc.name, status: "connected", lastSyncAt: null } });
  } else {
    const page = (await facebookPages(decrypt(src.accessEnc))).find((p) => p.id === id);
    if (!page) return;
    // Keep only the page's own token.
    await prisma.reviewSource.update({ where: { id: src.id }, data: { externalId: page.id, displayName: page.name, accessEnc: encrypt(page.access_token), status: "connected", lastSyncAt: null } });
  }
  after(() => syncAll(store.id).catch((e) => console.error("[reviews] first sync", (e as Error).message)));
  redirect("/app/reviews?connect=done");
}

export async function disconnectSource(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  await prisma.reviewSource.deleteMany({ where: { storeId: store.id, platform: str(fd.get("platform")) } });
  revalidatePath(PATH);
}

export async function syncNow() {
  const { store } = await requireStore();
  await syncAll(store.id);
  revalidatePath(PATH);
}
