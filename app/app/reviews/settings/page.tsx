import Link from "next/link";
import { canManage, requireStore } from "@/lib/auth";
import { getReviewSettings } from "@/lib/reviews/settings";
import { canTextCustomers } from "@/lib/reviews/texts";
import { ReviewSettingsForm } from "@/components/ReviewForms";

export const metadata = { title: "Review settings" };

export default async function ReviewSettings() {
  const { store, role } = await requireStore();
  const s = await getReviewSettings(store.id);
  const hasLine = await canTextCustomers(store.id);
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <div className="row"><h1>Review settings</h1><span className="sp" /><Link className="btn" href="/app/reviews">Back to reviews</Link></div>
      {!canManage(role) && <p className="warn">Only an owner or manager can change these settings.</p>}
      {!hasLine && <p className="warn" style={{ margin: 0 }}>Review requests by text go out from your shop&apos;s own number. Set up your number on the <Link href="/app/phone">Phone</Link> screen first; until then only email requests are sent.</p>}
      <ReviewSettingsForm s={s} disabled={!canManage(role)} />
    </div>
  );
}
