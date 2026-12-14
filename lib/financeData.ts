import "server-only";
import { prisma } from "./db";
import { totals } from "./tickets";
import { kindOf } from "./finance";
import { startOfDay } from "./time";

type StoreLike = { id: string; timezone: string; taxBps: number };

/**
 * Money the shop took through Repairportal between two day keys (end exclusive),
 * with sales tax taken out, because tax collected belongs to the state.
 */
export async function posIncome(store: StoreLike, from: string, to: string) {
  const pays = await prisma.payment.findMany({
    where: { storeId: store.id, createdAt: { gte: startOfDay(from, store.timezone), lt: startOfDay(to, store.timezone) } },
    include: { ticket: { include: { lines: true } }, sale: true },
  });
  let repairs = 0, products = 0, tax = 0;
  for (const p of pays) {
    let t = 0;
    if (p.ticket) {
      const tt = totals(p.ticket.lines, [], store.taxBps);
      t = tt.total > 0 ? Math.round((p.amount * tt.tax) / tt.total) : 0;
      repairs += p.amount - t;
    } else if (p.sale) {
      t = Math.min(p.sale.tax, Math.max(0, p.amount));
      products += p.amount - t;
    } else {
      repairs += p.amount;
    }
    tax += t;
  }
  return { repairs, products, tax, taken: repairs + products + tax };
}

/** Bank lines between two day keys, totalled by category. */
export async function bankTotals(storeId: string, from: string, to: string) {
  const txs = await prisma.bankTransaction.findMany({ where: { storeId, day: { gte: from, lt: to } }, select: { category: true, amount: true } });
  const income: Record<string, number> = {}, expense: Record<string, number> = {}, excluded: Record<string, number> = {};
  let deposits = 0, reviewIn = 0, reviewOut = 0, reviewCount = 0;
  for (const t of txs) {
    const k = kindOf(t.category);
    if (k === "sales") deposits += t.amount;
    else if (k === "excluded") excluded[t.category] = (excluded[t.category] ?? 0) + t.amount;
    else if (k === "review") {
      reviewCount++;
      if (t.amount > 0) reviewIn += t.amount; else reviewOut += -t.amount;
    } else if (k === "income") income[t.category] = (income[t.category] ?? 0) + t.amount;
    // Money back into the account under an expense category (a refund) lowers that expense.
    else expense[t.category] = (expense[t.category] ?? 0) - t.amount;
  }
  return { income, expense, excluded, deposits, reviewIn, reviewOut, reviewCount, count: txs.length };
}
