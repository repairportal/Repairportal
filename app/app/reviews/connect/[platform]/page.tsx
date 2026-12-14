import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { decrypt } from "@/lib/crypto";
import { googleLocations, googleToken } from "@/lib/reviews/google";
import { facebookPages } from "@/lib/reviews/facebook";
import { chooseLocation } from "@/app/actions/reviews";

export const metadata = { title: "Connect reviews" };

export default async function ChooseLocation({ params }: { params: Promise<{ platform: string }> }) {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const { platform } = await params;
  const src = await prisma.reviewSource.findFirst({ where: { storeId: store.id, platform } });
  if (!src) redirect("/app/reviews");
  let options: { id: string; name: string; detail: string }[] = [];
  let error = "";
  try {
    options = platform === "google"
      ? (await googleLocations(await googleToken(src))).map((l) => ({ id: l.id, name: l.name, detail: l.address }))
      : (await facebookPages(decrypt(src.accessEnc))).map((p) => ({ id: p.id, name: p.name, detail: "" }));
  } catch (e) {
    error = (e as Error).message;
  }
  const site = platform === "google" ? "Google" : "Facebook";
  return (
    <div className="grid" style={{ maxWidth: 640 }}>
      <h1>Which {platform === "google" ? "location" : "page"} is {store.name}?</h1>
      {error && <p className="err">{site} said: {error}</p>}
      {!error && options.length === 0 && <p className="warn">This {site} account doesn&apos;t manage any {platform === "google" ? "business locations" : "pages"}. Sign in with the account that owns your shop&apos;s profile.</p>}
      {options.map((o) => (
        <form key={o.id} action={chooseLocation} className="card row">
          <input type="hidden" name="platform" value={platform} />
          <input type="hidden" name="locationId" value={o.id} />
          <div><b>{o.name}</b>{o.detail && <div className="small mut">{o.detail}</div>}</div>
          <span className="sp" />
          <button className="pri">This one</button>
        </form>
      ))}
      <Link href="/app/reviews">Cancel</Link>
    </div>
  );
}
