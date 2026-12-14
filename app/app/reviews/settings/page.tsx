import Link from "next/link";
import { canManage, requireStore } from "@/lib/auth";
import { getReviewSettings } from "@/lib/reviews/settings";
import { ReviewSettingsForm } from "@/components/ReviewForms";

export const metadata = { title: "Review settings" };

export default async function ReviewSettings() {
  const { store, role } = await requireStore();
  const s = await getReviewSettings(store.id);
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <div className="row"><h1>Review settings</h1><span className="sp" /><Link className="btn" href="/app/reviews">Back to reviews</Link></div>
      {!canManage(role) && <p className="warn">Only an owner or manager can change these settings.</p>}
      <ReviewSettingsForm s={s} disabled={!canManage(role)} />
    </div>
  );
}
