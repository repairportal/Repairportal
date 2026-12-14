"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canManage, hashPassword, requireStore } from "@/lib/auth";
import { staffLimit } from "@/lib/billing";
import { cents, digits, int, money, str } from "@/lib/format";
import { STATUSES, statusOf, totals } from "@/lib/tickets";
import { partPrice } from "@/lib/pricing";
import { parsePriceList } from "@/lib/suppliers";
import { screenGrade } from "@/lib/grades";
import type { FormState } from "./auth";

const VALID = new Set(STATUSES.map((s) => s.key));

async function ownTicket(storeId: string, id: string) {
  const t = await prisma.ticket.findFirst({ where: { id, storeId }, include: { lines: true, payments: true } });
  if (!t) throw new Error("Ticket not found");
  return t;
}
const event = (ticketId: string, text: string, author: string, auto = true) =>
  prisma.ticketEvent.create({ data: { ticketId, text, author, auto } });
const tpath = (n: number) => `/app/tickets/${n}`;

/* ---------- customers ---------- */
export async function findCustomers(q: string) {
  const { store } = await requireStore();
  q = q.trim();
  if (!q) return [];
  const d = digits(q);
  return prisma.customer.findMany({
    where: {
      storeId: store.id,
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        ...(d.length >= 3 ? [{ phoneDigits: { contains: d } }] : []),
      ],
    },
    include: { devices: true },
    take: 6,
    orderBy: { name: "asc" },
  });
}

export async function saveCustomer(_: FormState, fd: FormData): Promise<FormState> {
  const { store } = await requireStore();
  const id = str(fd.get("id"));
  const data = { name: str(fd.get("name")), phone: str(fd.get("phone")), phoneDigits: digits(str(fd.get("phone"))), email: str(fd.get("email")), notes: str(fd.get("notes")) };
  if (!data.name && !data.phone) return { error: "Add a name or phone number." };
  if (!data.name) data.name = data.phone;
  if (data.phoneDigits.length >= 7) {
    const dup = await prisma.customer.findFirst({ where: { storeId: store.id, phoneDigits: data.phoneDigits, NOT: id ? { id } : undefined } });
    if (dup) return { error: `That phone number already belongs to ${dup.name}.` };
  }
  if (id) {
    const r = await prisma.customer.updateMany({ where: { id, storeId: store.id }, data });
    if (!r.count) return { error: "Customer not found." };
    revalidatePath(`/app/customers/${id}`);
    return { ok: "Saved" };
  }
  const c = await prisma.customer.create({ data: { ...data, storeId: store.id } });
  redirect(`/app/customers/${c.id}`);
}

export async function deleteCustomer(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  const id = str(fd.get("id"));
  const n = await prisma.ticket.count({ where: { customerId: id, storeId: store.id } });
  if (n) redirect(`/app/customers/${id}?error=has-tickets`);
  await prisma.customer.deleteMany({ where: { id, storeId: store.id } });
  redirect("/app/customers");
}

/* ---------- check-in ---------- */
export async function checkIn(_: FormState, fd: FormData): Promise<FormState> {
  const { store, user } = await requireStore();
  let customerId = str(fd.get("customerId"));
  let deviceId = str(fd.get("deviceId"));
  const cname = str(fd.get("cname")), cphone = str(fd.get("cphone"));
  if (!customerId && !cname && !cphone) return { error: "Add a customer name or phone number." };
  if (!deviceId && !str(fd.get("dbrand")) && !str(fd.get("dmodel"))) return { error: "Add the device brand or model." };
  if (customerId && !(await prisma.customer.findFirst({ where: { id: customerId, storeId: store.id } }))) return { error: "Customer not found." };
  if (deviceId && !(await prisma.device.findFirst({ where: { id: deviceId, storeId: store.id, customerId } }))) deviceId = "";
  const problems = fd.getAll("problems").map(String);
  const dep = cents(fd.get("deposit"));
  const part = str(fd.get("partId")) ? await prisma.inventoryItem.findFirst({ where: { id: str(fd.get("partId")), storeId: store.id } }) : null;
  const laborRaw = str(fd.get("labor"));
  const labor = laborRaw === "" ? (part ? store.laborCents : 0) : Math.max(0, cents(laborRaw));
  const discount = fd.get("discount") === "on" ? Math.min(store.maxDiscountCents, part || labor ? store.maxDiscountCents : 0) : 0;
  const quote = Math.max(0, (part?.price ?? 0) + labor - discount);
  const assigneeId = str(fd.get("assignee")) || null;
  if (assigneeId && !(await prisma.membership.findFirst({ where: { id: assigneeId, storeId: store.id } }))) return { error: "Unknown technician." };
  const due = str(fd.get("due"));

  const ticket = await prisma.$transaction(async (tx) => {
    if (!customerId) {
      const c = await tx.customer.create({ data: { storeId: store.id, name: cname || cphone, phone: cphone, phoneDigits: digits(cphone), email: str(fd.get("cemail")) } });
      customerId = c.id;
    }
    if (!deviceId) {
      const d = await tx.device.create({ data: { storeId: store.id, customerId, type: str(fd.get("dtype")) || "Phone", brand: str(fd.get("dbrand")), model: str(fd.get("dmodel")), serial: str(fd.get("dserial")), color: str(fd.get("dcolor")) } });
      deviceId = d.id;
    }
    // Atomically reserve the next ticket number for this store.
    const s = await tx.store.update({ where: { id: store.id }, data: { nextTicketNo: { increment: 1 } }, select: { nextTicketNo: true } });
    const number = s.nextTicketNo - 1;
    if (part) await tx.inventoryItem.update({ where: { id: part.id }, data: { qty: { decrement: 1 } } });
    return tx.ticket.create({
      data: {
        storeId: store.id, number, customerId, deviceId, problems, issue: str(fd.get("issue")),
        condition: fd.getAll("condition").map(String), passcode: str(fd.get("passcode")), accessories: str(fd.get("accessories")),
        rush: fd.get("rush") === "on", assigneeId, dueAt: due ? new Date(due + "T17:00:00") : null,
        estimateState: quote ? "approved" : "none", estimateAt: quote ? new Date() : null, estimateAmount: quote || null,
        lines: { create: [
          ...(part ? [{ kind: "PART" as const, inventoryItemId: part.id, name: part.name, qty: 1, unitPrice: part.price, unitCost: part.cost, taxable: true }] : []),
          ...(labor ? [{ kind: "LABOR" as const, name: "Labor: " + (problems.join(", ") || "repair"), qty: 1, unitPrice: labor, taxable: store.taxLabor }] : []),
          ...(discount ? [{ kind: "OTHER" as const, name: "Discount", qty: 1, unitPrice: -discount, taxable: false }] : []),
        ] },
        payments: dep ? { create: { storeId: store.id, amount: dep, method: str(fd.get("depositMethod")) || "Cash", note: "Deposit" } } : undefined,
        events: { create: { text: `Checked in${quote ? ` with a quote of ${money(quote, store.currency)}` : ""}${dep ? `, deposit ${money(dep, store.currency)}` : ""}`, author: user.name, auto: true } },
      },
    });
  });
  redirect(`/app/tickets/${ticket.number}?new=1`);
}

/* ---------- tickets ---------- */
export async function setStatus(ticketId: string, status: string) {
  const { store, user } = await requireStore();
  if (!VALID.has(status as TicketStatus)) return;
  const t = await ownTicket(store.id, ticketId);
  if (t.status === status) return;
  await prisma.ticket.update({ where: { id: t.id }, data: { status: status as TicketStatus, closedAt: status === "DONE" ? new Date() : null } });
  await event(t.id, `Status changed: ${statusOf(t.status).label} → ${statusOf(status).label}`, user.name);
  revalidatePath("/app/tickets");
  revalidatePath(tpath(t.number));
}
export async function setStatusForm(fd: FormData) {
  await setStatus(str(fd.get("id")), str(fd.get("status")));
}

export async function updateTicket(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const assigneeId = str(fd.get("assignee")) || null;
  if (assigneeId && !(await prisma.membership.findFirst({ where: { id: assigneeId, storeId: store.id } }))) return;
  const due = str(fd.get("due"));
  await prisma.ticket.update({ where: { id: t.id }, data: { issue: str(fd.get("issue")), rush: fd.get("rush") === "on", assigneeId, dueAt: due ? new Date(due + "T17:00:00") : null } });
  await event(t.id, "Ticket details updated", user.name);
  revalidatePath(tpath(t.number));
}

export async function addPart(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const item = await prisma.inventoryItem.findFirst({ where: { id: str(fd.get("itemId")), storeId: store.id } });
  if (!item) return;
  const qty = Math.max(1, int(fd.get("qty"), 1));
  await prisma.$transaction([
    prisma.ticketLine.create({ data: { ticketId: t.id, kind: "PART", inventoryItemId: item.id, name: item.name, qty, unitPrice: item.price, unitCost: item.cost, taxable: true } }),
    prisma.inventoryItem.update({ where: { id: item.id }, data: { qty: { decrement: qty } } }),
    prisma.ticketEvent.create({ data: { ticketId: t.id, text: `Added part: ${qty} × ${item.name}`, author: user.name, auto: true } }),
  ]);
  revalidatePath(tpath(t.number));
}

export async function addLabor(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const name = str(fd.get("name"));
  if (!name) return;
  const price = str(fd.get("price")) === "" ? store.laborCents : cents(fd.get("price"));
  await prisma.ticketLine.create({ data: { ticketId: t.id, kind: "LABOR", name, qty: 1, unitPrice: price, taxable: store.taxLabor } });
  await event(t.id, `Added: ${name} ${money(price, store.currency)}`, user.name);
  revalidatePath(tpath(t.number));
}

export async function addDiscount(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  if (t.lines.some((l) => l.kind === "OTHER" && l.unitPrice < 0)) return;
  const amount = Math.min(store.maxDiscountCents, Math.max(0, cents(fd.get("amount")) || store.maxDiscountCents));
  if (!amount) return;
  await prisma.ticketLine.create({ data: { ticketId: t.id, kind: "OTHER", name: "Discount", qty: 1, unitPrice: -amount, taxable: false } });
  await event(t.id, `Discount ${money(amount, store.currency)} applied`, user.name);
  revalidatePath(tpath(t.number));
}

export async function updateLine(fd: FormData) {
  const { store } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const line = t.lines.find((l) => l.id === str(fd.get("lineId")));
  if (!line) return;
  const qty = Math.max(0, int(fd.get("qty"), line.qty));
  let unitPrice = cents(fd.get("price"));
  if (line.kind === "OTHER" && line.unitPrice < 0) unitPrice = -Math.min(store.maxDiscountCents, Math.abs(unitPrice));
  const ops = [prisma.ticketLine.update({ where: { id: line.id }, data: { qty, unitPrice } })];
  if (line.kind === "PART" && line.inventoryItemId && qty !== line.qty)
    ops.push(prisma.inventoryItem.updateMany({ where: { id: line.inventoryItemId, storeId: store.id }, data: { qty: { increment: line.qty - qty } } }) as never);
  await prisma.$transaction(ops);
  revalidatePath(tpath(t.number));
}

export async function deleteLine(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const line = t.lines.find((l) => l.id === str(fd.get("lineId")));
  if (!line) return;
  await prisma.$transaction([
    prisma.ticketLine.delete({ where: { id: line.id } }),
    ...(line.kind === "PART" && line.inventoryItemId ? [prisma.inventoryItem.updateMany({ where: { id: line.inventoryItemId, storeId: store.id }, data: { qty: { increment: line.qty } } })] : []),
    prisma.ticketEvent.create({ data: { ticketId: t.id, text: `Removed: ${line.name}`, author: user.name, auto: true } }),
  ]);
  revalidatePath(tpath(t.number));
}

export async function setEstimate(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const state = str(fd.get("state"));
  if (!["sent", "approved", "declined"].includes(state)) return;
  const tt = totals(t.lines, t.payments, store.taxBps);
  let status = t.status;
  if (state === "sent" && t.status !== "DONE") status = "WAITING_APPROVAL";
  if (state === "approved" && t.status === "WAITING_APPROVAL") status = "IN_REPAIR";
  await prisma.ticket.update({ where: { id: t.id }, data: { estimateState: state, estimateAt: new Date(), estimateAmount: tt.total, status } });
  await event(t.id, `Estimate ${state} at ${money(tt.total, store.currency)}`, user.name);
  revalidatePath(tpath(t.number));
}

export async function addPayment(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const tt = totals(t.lines, t.payments, store.taxBps);
  const close = fd.get("close") === "1";
  const amount = close ? tt.bal : cents(fd.get("amount"));
  const method = str(fd.get("method")) || "Cash";
  if (amount) {
    await prisma.payment.create({ data: { storeId: store.id, ticketId: t.id, amount, method } });
    await event(t.id, `Payment ${money(amount, store.currency)} by ${method}`, user.name);
  }
  if (close) {
    await prisma.ticket.update({ where: { id: t.id }, data: { status: "DONE", closedAt: new Date() } });
    await event(t.id, `Status changed: ${statusOf(t.status).label} → Done`, user.name);
  }
  revalidatePath(tpath(t.number));
}

export async function deletePayment(fd: FormData) {
  const { store, user, role } = await requireStore();
  if (!canManage(role)) return;
  const t = await ownTicket(store.id, str(fd.get("id")));
  const p = t.payments.find((x) => x.id === str(fd.get("paymentId")));
  if (!p) return;
  await prisma.payment.delete({ where: { id: p.id } });
  await event(t.id, `Payment removed: ${money(p.amount, store.currency)} ${p.method}`, user.name);
  revalidatePath(tpath(t.number));
}

export async function addNote(fd: FormData) {
  const { store, user } = await requireStore();
  const t = await ownTicket(store.id, str(fd.get("id")));
  const text = str(fd.get("text"));
  if (text) await event(t.id, text, user.name, false);
  revalidatePath(tpath(t.number));
}

export async function deleteTicket(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  const t = await ownTicket(store.id, str(fd.get("id")));
  await prisma.$transaction([
    ...t.lines.filter((l) => l.kind === "PART" && l.inventoryItemId).map((l) => prisma.inventoryItem.updateMany({ where: { id: l.inventoryItemId!, storeId: store.id }, data: { qty: { increment: l.qty } } })),
    prisma.ticket.delete({ where: { id: t.id } }),
  ]);
  redirect("/app/tickets");
}

/* ---------- inventory ---------- */
export async function saveItem(_: FormState, fd: FormData): Promise<FormState> {
  const { store } = await requireStore();
  const id = str(fd.get("id"));
  const autoPrice = fd.get("autoPrice") === "on";
  const cost = cents(fd.get("cost"));
  const kind = ["part", "accessory", "device"].includes(str(fd.get("kind"))) ? str(fd.get("kind")) : "part";
  const g = screenGrade(str(fd.get("name")));
  const data = { kind, grade: g.grade, gradeLabel: g.label, name: str(fd.get("name")), sku: str(fd.get("sku")), category: str(fd.get("category")), supplier: str(fd.get("supplier")), supplierSku: str(fd.get("supplierSku")), autoPrice, cost, price: autoPrice ? partPrice(cost, store.partMarkupBps) : cents(fd.get("price")), qty: int(fd.get("qty")), minQty: int(fd.get("minQty"), 1) };
  if (!data.name) return { error: "Give the item a name." };
  const prev = id ? await prisma.inventoryItem.findFirst({ where: { id, storeId: store.id } }) : null;
  if (!prev || prev.cost !== cost) Object.assign(data, { costUpdatedAt: new Date() });
  if (id) await prisma.inventoryItem.updateMany({ where: { id, storeId: store.id }, data });
  else await prisma.inventoryItem.create({ data: { ...data, storeId: store.id } });
  redirect("/app/inventory");
}
export async function adjustStock(fd: FormData) {
  const { store } = await requireStore();
  await prisma.inventoryItem.updateMany({ where: { id: str(fd.get("id")), storeId: store.id }, data: { qty: { increment: int(fd.get("d")) } } });
  revalidatePath("/app/inventory");
}
export async function deleteItem(fd: FormData) {
  const { store, role } = await requireStore();
  if (!canManage(role)) return;
  await prisma.inventoryItem.deleteMany({ where: { id: str(fd.get("id")), storeId: store.id } });
  redirect("/app/inventory");
}

/* ---------- settings & team ---------- */
export async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can change settings." };
  const rate = parseFloat(str(fd.get("taxRate")) || "0");
  if (!(rate >= 0 && rate < 30)) return { error: "Enter a tax rate between 0 and 30%." };
  await prisma.store.update({
    where: { id: store.id },
    data: { name: str(fd.get("name")) || store.name, phone: str(fd.get("phone")), email: str(fd.get("email")), address: str(fd.get("address")), currency: str(fd.get("currency")) || "USD", taxBps: Math.round(rate * 100), taxLabor: fd.get("taxLabor") === "all", laborCents: Math.max(0, cents(fd.get("labor"))), maxDiscountCents: Math.max(0, cents(fd.get("maxDiscount"))), partMarkupBps: Math.max(0, Math.round(parseFloat(str(fd.get("markup")) || "0") * 100)), dueDays: Math.max(0, int(fd.get("dueDays"), 2)), nextTicketNo: Math.max(1, int(fd.get("nextTicketNo"), store.nextTicketNo)), invoiceTerms: str(fd.get("invoiceTerms")) },
  });
  revalidatePath("/app", "layout");
  return { ok: "Settings saved" };
}

export async function addStaff(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can add staff." };
  const email = str(fd.get("email")).toLowerCase(), name = str(fd.get("name")), pw = String(fd.get("password") ?? "");
  const r = str(fd.get("role")) as "MANAGER" | "TECH" | "FRONT_DESK";
  if (!["MANAGER", "TECH", "FRONT_DESK"].includes(r)) return { error: "Pick a role." };
  if (!/^\S+@\S+\.\S+$/.test(email) || !name) return { error: "Enter a name and a valid email." };
  const limit = staffLimit(store);
  if (limit !== null && (await prisma.membership.count({ where: { storeId: store.id } })) >= limit)
    return { error: `Your plan includes up to ${limit} staff logins. Upgrade your plan in Settings → Plan and billing to add more.` };
  let u = await prisma.user.findUnique({ where: { email } });
  if (!u) {
    if (pw.length < 8) return { error: "Set a temporary password of at least 8 characters." };
    u = await prisma.user.create({ data: { email, name, passwordHash: await hashPassword(pw) } });
  }
  if (await prisma.membership.findUnique({ where: { userId_storeId: { userId: u.id, storeId: store.id } } })) return { error: "That person is already on your team." };
  await prisma.membership.create({ data: { userId: u.id, storeId: store.id, role: r } });
  revalidatePath("/app/settings");
  return { ok: `${name} can now log in with ${email}.` };
}

export async function removeStaff(fd: FormData) {
  const { store, role, membershipId } = await requireStore();
  if (!canManage(role)) return;
  const id = str(fd.get("id"));
  if (id === membershipId) return;
  const m = await prisma.membership.findFirst({ where: { id, storeId: store.id, NOT: { role: "OWNER" } } });
  if (!m) return;
  await prisma.$transaction([
    prisma.membership.delete({ where: { id: m.id } }),
    prisma.session.deleteMany({ where: { userId: m.userId, storeId: store.id } }),
  ]);
  revalidatePath("/app/settings");
}

export async function importPriceList(_: FormState, fd: FormData): Promise<FormState> {
  const { store, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can update prices." };
  const supplier = str(fd.get("supplier")) || "Supplier";
  const file = fd.get("file");
  let text = str(fd.get("text"));
  if (file && typeof file !== "string" && file.size) text = await file.text();
  if (!text) return { error: "Choose a price list file or paste it in." };
  let parts;
  try { parts = parsePriceList(text); } catch (e) { return { error: (e as Error).message }; }
  if (!parts.length) return { error: "No parts found in that price list." };
  const addNew = fd.get("addNew") === "on";
  const items = await prisma.inventoryItem.findMany({ where: { storeId: store.id } });
  const bySku = new Map(items.filter((i) => i.supplierSku && i.supplier.toLowerCase() === supplier.toLowerCase()).map((i) => [i.supplierSku.toLowerCase(), i]));
  const byName = new Map(items.map((i) => [i.name.toLowerCase(), i]));
  let updated = 0, added = 0, unchanged = 0, skipped = 0;
  const now = new Date();
  for (const p of parts.slice(0, 20000)) {
    const g = screenGrade(p.name);
    if (!g.keep) { skipped++; continue; } // screen grade the shop doesn't sell
    const hit = (p.sku && bySku.get(p.sku.toLowerCase())) || byName.get(p.name.toLowerCase());
    if (hit) {
      if (hit.cost === p.cost) { unchanged++; continue; }
      await prisma.inventoryItem.update({ where: { id: hit.id }, data: { cost: p.cost, costUpdatedAt: now, supplier, grade: g.grade, gradeLabel: g.label, ...(p.sku ? { supplierSku: p.sku } : {}), ...(hit.autoPrice ? { price: partPrice(p.cost, store.partMarkupBps) } : {}) } });
      updated++;
    } else if (addNew) {
      await prisma.inventoryItem.create({ data: { storeId: store.id, name: p.name, grade: g.grade, gradeLabel: g.label, supplier, supplierSku: p.sku, category: p.category ?? "", cost: p.cost, price: partPrice(p.cost, store.partMarkupBps), qty: 0, minQty: 0, costUpdatedAt: now } });
      added++;
    }
  }
  revalidatePath("/app/inventory");
  return { ok: `Prices updated: ${updated} changed, ${unchanged} already current${addNew ? `, ${added} new parts added` : ""}${skipped ? `, ${skipped} screens skipped (only Incell/Soft OLED for iPhone and OLED/Premium for Samsung are kept)` : ""}.` };
}

type RecvLine = { sku: string; name: string; qty: number; cost: number };
function parseReceiving(text: string): RecvLine[] {
  const rows = text.trim().split(/\r?\n/).map((r) => r.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.trim().replace(/^"|"$/g, "")));
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.toLowerCase());
  const f = (...n: string[]) => head.findIndex((h) => n.some((x) => h.includes(x)));
  const iS = f("sku", "part number", "item #", "item number"), iN = f("name", "description", "product", "title"), iQ = f("qty", "quantity", "shipped", "ordered"), iC = f("unit price", "unit cost", "price", "cost");
  if (iN < 0 || iQ < 0 || iC < 0) throw new Error("The invoice needs name (or description), quantity and unit price columns.");
  return rows.slice(1).flatMap((r) => {
    const qty = parseInt(r[iQ] ?? "", 10), cost = Math.round(parseFloat((r[iC] ?? "").replace(/[^0-9.]/g, "")) * 100);
    const name = (r[iN] ?? "").trim();
    return name && qty > 0 && Number.isFinite(cost) ? [{ sku: iS >= 0 ? (r[iS] ?? "").trim() : "", name, qty, cost }] : [];
  });
}

/** Receive a supplier purchase invoice: adds quantities to stock and updates costs (and auto prices). */
export async function receiveInvoice(_: FormState, fd: FormData): Promise<FormState> {
  const { store, user, role } = await requireStore();
  if (!canManage(role)) return { error: "Only owners and managers can receive stock." };
  const supplier = str(fd.get("supplier")) || "Supplier";
  const file = fd.get("file");
  let text = str(fd.get("text"));
  if (file && typeof file !== "string" && file.size) text = await file.text();
  let lines: RecvLine[];
  try { lines = parseReceiving(text); } catch (e) { return { error: (e as Error).message }; }
  if (!lines.length) return { error: "No lines found. Upload the supplier's invoice export (CSV) or paste it in." };
  const items = await prisma.inventoryItem.findMany({ where: { storeId: store.id } });
  const now = new Date();
  let created = 0;
  const pid = await prisma.$transaction(async (tx) => {
    const pi = await tx.purchaseInvoice.create({ data: { storeId: store.id, supplier, reference: str(fd.get("reference")), total: lines.reduce((s, l) => s + l.qty * l.cost, 0), createdBy: user.name } });
    for (const l of lines) {
      let it = (l.sku && items.find((i) => i.supplierSku.toLowerCase() === l.sku.toLowerCase())) || items.find((i) => i.name.toLowerCase() === l.name.toLowerCase());
      if (it) {
        it = await tx.inventoryItem.update({ where: { id: it.id }, data: { qty: { increment: l.qty }, cost: l.cost, costUpdatedAt: now, supplier, ...(l.sku ? { supplierSku: l.sku } : {}), ...(it.autoPrice ? { price: partPrice(l.cost, store.partMarkupBps) } : {}) } });
      } else {
        const g = screenGrade(l.name);
        it = await tx.inventoryItem.create({ data: { storeId: store.id, name: l.name, supplier, supplierSku: l.sku, cost: l.cost, price: partPrice(l.cost, store.partMarkupBps), qty: l.qty, minQty: 1, costUpdatedAt: now, grade: g.grade, gradeLabel: g.label } });
        items.push(it); created++;
      }
      await tx.purchaseLine.create({ data: { purchaseId: pi.id, inventoryItemId: it.id, supplierSku: l.sku, name: l.name, qty: l.qty, unitCost: l.cost } });
    }
    return pi.id;
  });
  revalidatePath("/app/inventory");
  return { ok: `Received ${lines.reduce((s, l) => s + l.qty, 0)} units on ${lines.length} lines${created ? ` (${created} new items created)` : ""}. Stock and costs are updated.`, id: pid } as FormState;
}
