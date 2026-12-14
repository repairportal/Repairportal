import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import TimeKiosk from "@/components/TimeKiosk";
import { fmtTime } from "@/lib/time";

export const metadata = { title: "Shared time clock" };
export const dynamic = "force-dynamic";

export default async function Kiosk() {
  const { store } = await requireStore();
  const [members, open] = await Promise.all([
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } }),
    prisma.timeEntry.findMany({ where: { storeId: store.id, clockOut: null } }),
  ]);
  const openBy = new Map(open.map((e) => [e.membershipId, e.clockIn]));
  const people = members.map((m) => ({ id: m.id, name: m.user.name, hasPin: !!m.clockPinHash, inSince: openBy.has(m.id) ? fmtTime(openBy.get(m.id), store.timezone) : "" }));
  return (
    <div className="grid" style={{ maxWidth: 760, margin: "0 auto" }}>
      <div className="row"><h1>Clock in or out</h1><span className="sp" /><Link className="btn sm" href="/app/time">Done</Link></div>
      <p className="mut" style={{ margin: 0 }}>Tap your name, then enter your PIN. A manager sets PINs under Time clock › Pay and settings.</p>
      <TimeKiosk people={people} />
    </div>
  );
}
