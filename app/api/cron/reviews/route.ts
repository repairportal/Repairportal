import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { sweepReviewRequests } from "@/lib/reviews/requests";
import { syncAll } from "@/lib/reviews/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Called by Vercel Cron (see vercel.json) with Authorization: Bearer $CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sync = await syncAll();
  const requests = await sweepReviewRequests();
  return NextResponse.json({ ok: true, sync, requests });
}
