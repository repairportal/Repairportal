import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import Register from "@/components/Register";

export const metadata = { title: "Register" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const { store } = await requireStore();
  const sp = await searchParams;
  const [quick, ready] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { storeId: store.id, kind: { in: ["accessory", "device"] }, qty: { gt: 0 } }, orderBy: { name: "asc" }, take: 12 }),
    prisma.ticket.findMany({ where: { storeId: store.id, status: "READY" }, include: { customer: true, device: true, lines: true, payments: true }, orderBy: { number: "asc" }, take: 12 }),
  ]);
  const { totals } = await import("@/lib/tickets");
  const toT = (t: (typeof ready)[number]) => ({ id: t.id, number: t.number, customer: t.customer.name, customerId: t.customerId, device: [t.device?.brand, t.device?.model].filter(Boolean).join(" "), status: t.status, bal: totals(t.lines, t.payments, store.taxBps).bal });
  let pre = null;
  if (sp.ticket) {
    const t = await prisma.ticket.findFirst({ where: { storeId: store.id, number: parseInt(sp.ticket, 10) || -1 }, include: { customer: true, device: true, lines: true, payments: true } });
    if (t) pre = toT(t);
  }
  return (
    <>
      <h1 style={{ marginBottom: 14 }}>Register</h1>
      <Register taxBps={store.taxBps} currency={store.currency} quick={quick.map((i) => ({ id: i.id, name: i.name, price: i.price, qty: i.qty, kind: i.kind }))} ready={ready.map(toT)} pre={pre} />
    </>
  );
}
