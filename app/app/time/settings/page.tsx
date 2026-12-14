import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import TimeTabs from "@/components/TimeTabs";
import { PayScheduleForm, StaffPayForm } from "@/components/TimeSettingsForms";

export const metadata = { title: "Pay and settings" };

export default async function TimeSettings() {
  const { store } = await requireStore(["OWNER", "MANAGER"]);
  const members = await prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } });
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <div className="row"><h1>Pay and settings</h1></div>
      <TimeTabs on="/app/time/settings" manage />
      <PayScheduleForm timezone={store.timezone} payFrequency={store.payFrequency} payAnchor={store.payAnchor} />
      <div className="card">
        <h2>Pay rates and PINs</h2>
        <p className="small mut" style={{ marginTop: 0 }}>The PIN is for the shared tablet clock. Each person can also clock in from their own login.</p>
        {members.map((m) => <StaffPayForm key={m.id} id={m.id} name={m.user.name} rate={m.hourlyRateCents} hasPin={!!m.clockPinHash} />)}
      </div>
    </div>
  );
}
