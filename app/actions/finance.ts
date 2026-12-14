"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import { str } from "@/lib/format";
import { categorize, fingerprint, isCategory, kindOf, parseStatement, UNCATEGORIZED } from "@/lib/finance";
import type { FormState } from "./auth";

const OWNER = ["OWNER"] as const;
const refresh = () => revalidatePath("/app/finance", "layout");

export async function uploadStatement(_: FormState, fd: FormData): Promise<FormState> {
  const { store } = await requireStore([...OWNER]);
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose the statement file first." };
  if (file.size > 5 * 1024 * 1024) return { error: "That file is too big (over 5 MB). Download a shorter date range." };
  if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") return { error: "PDF statements aren't supported yet. On your bank's website, download the statement as CSV (sometimes called Excel or spreadsheet)." };

  let accountId = str(fd.get("accountId"));
  const newName = str(fd.get("newAccount")).slice(0, 60);
  if (accountId === "new" || !accountId) {
    if (!newName) return { error: "Give this account a name, for example “Chase business checking”." };
    accountId = (await prisma.bankAccount.create({ data: { storeId: store.id, name: newName } })).id;
  } else if (!(await prisma.bankAccount.findFirst({ where: { id: accountId, storeId: store.id } }))) {
    return { error: "Pick an account." };
  }

  const { rows, skipped, error } = parseStatement(await file.text());
  if (error) return { error };
  if (!rows.length) return { error: "No transactions found in that file." };
  const rules = await prisma.categoryRule.findMany({ where: { storeId: store.id } });
  const seen = new Map<string, number>();
  const data = rows.map((r) => {
    const base = fingerprint(r, 0);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const c = categorize(r.description, r.amount, rules);
    return { storeId: store.id, accountId, day: r.day, description: r.description, amount: r.amount, category: c.category, categorySource: c.source, fingerprint: fingerprint(r, n) };
  });
  const res = await prisma.bankTransaction.createMany({ data, skipDuplicates: true });
  await prisma.bankAccount.update({ where: { id: accountId }, data: { lastImportAt: new Date() } });
  const review = await prisma.bankTransaction.count({ where: { storeId: store.id, accountId, category: UNCATEGORIZED } });
  refresh();
  const dup = rows.length - res.count;
  return {
    ok: `Added ${res.count} transaction${res.count === 1 ? "" : "s"}` + (dup ? `, ${dup} were already here` : "") + (skipped ? `, skipped ${skipped} lines that weren't transactions` : "") + "." + (review ? ` ${review} need a category.` : ""),
    id: accountId,
  };
}

/** Change one line's category. With "remember", every other line from the same merchant follows, now and in future uploads. */
export async function setCategory(fd: FormData) {
  const { store } = await requireStore([...OWNER]);
  const id = str(fd.get("id"));
  const category = str(fd.get("category"));
  if (!isCategory(category)) return;
  const tx = await prisma.bankTransaction.findFirst({ where: { id, storeId: store.id } });
  if (!tx) return;
  await prisma.bankTransaction.update({ where: { id: tx.id }, data: { category, categorySource: "user" } });
  const match = str(fd.get("match")).toLowerCase().slice(0, 60);
  if (fd.get("remember") && match.length >= 3 && category !== UNCATEGORIZED) {
    await prisma.categoryRule.upsert({ where: { storeId_match: { storeId: store.id, match } }, create: { storeId: store.id, match, category }, update: { category } });
    // Apply to lines nobody picked by hand, with the same money direction rules as the guesses.
    const kind = kindOf(category);
    const sign = kind === "sales" || kind === "income" ? { gt: 0 } : kind === "expense" ? { lt: 0 } : undefined;
    await prisma.bankTransaction.updateMany({
      where: { storeId: store.id, categorySource: { not: "user" }, description: { contains: match, mode: "insensitive" }, ...(sign ? { amount: sign } : {}) },
      data: { category, categorySource: "rule" },
    });
  }
  refresh();
}

export async function deleteRule(fd: FormData) {
  const { store } = await requireStore([...OWNER]);
  await prisma.categoryRule.deleteMany({ where: { id: str(fd.get("id")), storeId: store.id } });
  refresh();
}

export async function deleteAccount(fd: FormData) {
  const { store } = await requireStore([...OWNER]);
  await prisma.bankAccount.deleteMany({ where: { id: str(fd.get("id")), storeId: store.id } });
  refresh();
}
