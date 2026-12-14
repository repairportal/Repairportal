import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import { checkState } from "@/lib/reviews/oauth";
import { googleExchange } from "@/lib/reviews/google";
import { facebookExchange } from "@/lib/reviews/facebook";

export const dynamic = "force-dynamic";

/** OAuth return. Tokens are saved encrypted; the owner then picks which location/page belongs to this shop. */
export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const { platform } = await params;
  const u = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/app/reviews?connect=${q}`, req.url));
  if (platform !== "google" && platform !== "facebook") return back("unavailable");
  if (!(await checkState(u.searchParams.get("state") ?? "", store.id, platform))) return back("expired");
  const code = u.searchParams.get("code");
  if (!code) return back("cancelled");
  try {
    const data =
      platform === "google"
        ? await googleExchange(code).then((t) => ({ accessEnc: encrypt(t.access), refreshEnc: t.refresh ? encrypt(t.refresh) : "", expiresAt: t.expiresAt }))
        : await facebookExchange(code).then((t) => ({ accessEnc: encrypt(t), refreshEnc: "", expiresAt: null }));
    const row = { ...data, status: "needs_location", externalId: "", displayName: "", lastError: "", lastSyncAt: null };
    await prisma.reviewSource.upsert({ where: { storeId_platform: { storeId: store.id, platform } }, create: { storeId: store.id, platform, ...row }, update: row });
  } catch (e) {
    console.error("[reviews] oauth", platform, (e as Error).message);
    return back("failed");
  }
  return NextResponse.redirect(new URL(`/app/reviews/connect/${platform}`, req.url));
}
