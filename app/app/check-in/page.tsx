import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import CheckInForm from "@/components/CheckInForm";

export const metadata = { title: "Check in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ customer?: string; device?: string }> }) {
  const { store } = await requireStore();
  const sp = await searchParams;
  const [members, parts] = await Promise.all([
    prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true } }),
    prisma.inventoryItem.findMany({ where: { storeId: store.id }, select: { id: true, name: true, price: true, qty: true, grade: true, gradeLabel: true }, orderBy: { name: "asc" } }),
  ]);
  const pre = sp.customer ? await prisma.customer.findFirst({ where: { id: sp.customer, storeId: store.id }, include: { devices: true } }) : null;
  const due = new Date(Date.now() + store.dueDays * 864e5).toISOString().slice(0, 10);
  return (
    <>
      <h1>Check in a repair</h1>
      <p className="mut" style={{ margin: "4px 0 14px" }}>Everything on one screen. Only a customer name or phone and the device are required.</p>
      <CheckInForm techs={members.map((m) => ({ id: m.id, name: m.user.name }))} due={due} pre={pre ? JSON.parse(JSON.stringify(pre)) : null} preDevice={sp.device} parts={parts} laborCents={store.laborCents} maxDiscount={store.maxDiscountCents} />
    </>
  );
}
