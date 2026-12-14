import { NextResponse } from "next/server";
import { requireStore } from "@/lib/auth";
import { makeState } from "@/lib/reviews/oauth";
import { googleAuthUrl } from "@/lib/reviews/google";
import { facebookAuthUrl } from "@/lib/reviews/facebook";
import { SOURCES } from "@/lib/reviews/sources";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const { platform } = await params;
  const src = SOURCES.find((s) => s.key === platform);
  if (!src || !src.ready()) return NextResponse.redirect(new URL("/app/reviews?connect=unavailable", req.url));
  const state = await makeState(store.id, platform);
  return NextResponse.redirect(platform === "google" ? googleAuthUrl(state) : facebookAuthUrl(state));
}
