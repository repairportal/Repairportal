import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { sweepReviewRequests } from "@/lib/reviews/requests";

export const dynamic = "force-dynamic";

/** Called by Vercel Cron (see vercel.json) with Authorization: Bearer $CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const requests = await sweepReviewRequests();
  return NextResponse.json({ ok: true, requests });
}
