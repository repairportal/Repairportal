"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { money } from "@/lib/format";
import { totals } from "@/lib/tickets";

const Cart = z.object({
  customerId: z.string().optional().nullable(),
  method: z.string().min(1).max(30),
  closeTickets: z.boolean(),
  items: z.array(z.object({ id: z.string(), qty: z.number().int().min(1).max(999), serial: z.string().max(80).optional() })).max(100),
  tickets: z.array(z.string()).max(20),
});
export type CheckoutResult = { error?: string; number?: number };

/** Ring up products and/or repair ticket balances. Prices come from the database, never the browser. */
export async function checkout(input: unknown): Promise<CheckoutResult> {
  const { store, user } = await requireStore();
  const p = Cart.safeParse(input);
  if (!p.success) return { error: "Something in the cart isn't valid." };
  const cart = p.data;
  if (!cart.items.length && !cart.tickets.length) return { error: "The cart is empty." };

  const items = await prisma.inventoryItem.findMany({ where: { storeId: store.id, id: { in: cart.items.map((i) => i.id) } } });
  if (items.length !== new Set(cart.items.map((i) => i.id)).size) return { error: "An item in the cart no longer exists." };
  const tickets = await prisma.ticket.findMany({ where: { storeId: store.id, id: { in: cart.tickets } }, include: { lines: true, payments: true } });
  if (tickets.length !== new Set(cart.tickets).size) return { error: "A ticket in the cart wasn't found." };
  const customerId = cart.customerId && (await prisma.customer.findFirst({ where: { id: cart.customerId, storeId: store.id } })) ? cart.customerId : tickets[0]?.customerId ?? null;

  const productLines = cart.items.map((ci) => {
    const it = items.find((i) => i.id === ci.id)!;
    return { kind: "PRODUCT", inventoryItemId: it.id, name: it.name, serial: ci.serial ?? "", qty: ci.qty, unitPrice: it.price, unitCost: it.cost, taxable: true };
  });
  const ticketLines = tickets.map((t) => {
    const bal = totals(t.lines, t.payments, store.taxBps).bal;
    return { t, bal, line: { kind: "TICKET", ticketId: t.id, name: `Repair ticket #${t.number}`, qty: 1, unitPrice: Math.max(0, bal), unitCost: 0, taxable: false } };
  });
  const productSub = productLines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const tax = Math.round((productSub * store.taxBps) / 10000); // goods are always taxable
  const ticketSum = ticketLines.reduce((s, x) => s + x.line.unitPrice, 0);
  const total = productSub + tax + ticketSum;

  const sale = await prisma.$transaction(async (tx) => {
    const s = await tx.store.update({ where: { id: store.id }, data: { nextInvoiceNo: { increment: 1 } }, select: { nextInvoiceNo: true } });
    const number = s.nextInvoiceNo - 1;
    const sale = await tx.sale.create({
      data: { storeId: store.id, number, customerId, cashier: user.name, subtotal: productSub + ticketSum, tax, total, method: cart.method, lines: { create: [...productLines, ...ticketLines.map((x) => x.line)] } },
    });
    if (productSub + tax > 0) await tx.payment.create({ data: { storeId: store.id, saleId: sale.id, amount: productSub + tax, method: cart.method, note: `Invoice #${number}` } });
    for (const ci of cart.items) await tx.inventoryItem.update({ where: { id: ci.id }, data: { qty: { decrement: ci.qty } } });
    for (const { t, line } of ticketLines) {
      if (line.unitPrice > 0) await tx.payment.create({ data: { storeId: store.id, ticketId: t.id, saleId: sale.id, amount: line.unitPrice, method: cart.method, note: `Paid at register, invoice #${number}` } });
      await tx.ticketEvent.create({ data: { ticketId: t.id, author: user.name, auto: true, text: `Paid ${money(line.unitPrice, store.currency)} by ${cart.method} at the register (invoice #${number})` } });
      if (cart.closeTickets && t.status !== "DONE") {
        await tx.ticket.update({ where: { id: t.id }, data: { status: "DONE", closedAt: new Date() } });
        await tx.ticketEvent.create({ data: { ticketId: t.id, author: user.name, auto: true, text: "Status changed → Done (picked up)" } });
      }
    }
    return sale;
  });
  revalidatePath("/app", "layout");
  return { number: sale.number };
}

export async function searchRegister(q: string) {
  const { store } = await requireStore();
  q = q.trim();
  if (!q) return { items: [], tickets: [] };
  const n = parseInt(q.replace(/^#/, ""), 10);
  const [items, tickets] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { storeId: store.id, OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }, take: 8, orderBy: { name: "asc" } }),
    prisma.ticket.findMany({
      where: { storeId: store.id, OR: [...(Number.isFinite(n) ? [{ number: n }] : []), { customer: { name: { contains: q, mode: "insensitive" } } }] },
      include: { customer: true, device: true, lines: true, payments: true }, take: 5, orderBy: { number: "desc" },
    }),
  ]);
  return {
    items: items.map((i) => ({ id: i.id, name: i.name, price: i.price, qty: i.qty, kind: i.kind })),
    tickets: tickets.map((t) => ({ id: t.id, number: t.number, customer: t.customer.name, customerId: t.customerId, device: [t.device?.brand, t.device?.model].filter(Boolean).join(" "), status: t.status, bal: totals(t.lines, t.payments, store.taxBps).bal })),
  };
}

export async function voidSale(fd: FormData) {
  const { store, user, role } = await requireStore();
  if (!canManage(role)) return;
  const sale = await prisma.sale.findFirst({ where: { id: String(fd.get("id")), storeId: store.id, voidedAt: null }, include: { lines: true } });
  if (!sale) return;
  await prisma.$transaction([
    ...sale.lines.filter((l) => l.kind === "PRODUCT" && l.inventoryItemId).map((l) => prisma.inventoryItem.updateMany({ where: { id: l.inventoryItemId!, storeId: store.id }, data: { qty: { increment: l.qty } } })),
    prisma.payment.deleteMany({ where: { saleId: sale.id, storeId: store.id } }),
    ...sale.lines.filter((l) => l.ticketId).map((l) => prisma.ticketEvent.create({ data: { ticketId: l.ticketId!, author: user.name, auto: true, text: `Register payment voided (invoice #${sale.number})` } })),
    prisma.sale.update({ where: { id: sale.id }, data: { voidedAt: new Date() } }),
  ]);
  redirect(`/app/sales/${sale.number}`);
}
