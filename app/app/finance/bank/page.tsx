import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import FinanceTabs from "@/components/FinanceTabs";
import { CategoryPicker, StatementUpload } from "@/components/FinanceParts";
import { deleteAccount, deleteRule } from "@/app/actions/finance";
import { CATEGORIES, merchantKey, UNCATEGORIZED } from "@/lib/finance";
import { fmtDateTime, money } from "@/lib/format";
import { addMonths, fmtDayKey } from "@/lib/time";

export const metadata = { title: "Bank transactions" };
export const dynamic = "force-dynamic";
const LIMIT = 500;

export default async function Bank({ searchParams }: { searchParams: Promise<{ m?: string; y?: string; c?: string; a?: string }> }) {
  const { store } = await requireStore(["OWNER"]);
  const sp = await searchParams;
  const m = (v: number) => money(v, store.currency);
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : null;
  const year = !month && sp.y && /^\d{4}$/.test(sp.y) ? sp.y : null;
  const range = month ? { gte: `${month}-01`, lt: addMonths(`${month}-01`, 1) } : year ? { gte: `${year}-01-01`, lt: `${+year + 1}-01-01` } : undefined;
  const cat = sp.c && CATEGORIES.some((c) => c.name === sp.c) ? sp.c : "";
  const where = { storeId: store.id, ...(range ? { day: range } : {}), ...(cat ? { category: cat } : {}), ...(sp.a ? { accountId: sp.a } : {}) };

  const [accounts, txs, total, review, rules] = await Promise.all([
    prisma.bankAccount.findMany({ where: { storeId: store.id }, orderBy: { createdAt: "asc" }, include: { _count: { select: { transactions: true } } } }),
    prisma.bankTransaction.findMany({ where, orderBy: [{ day: "desc" }, { createdAt: "asc" }], take: LIMIT, include: { account: true } }),
    prisma.bankTransaction.count({ where }),
    prisma.bankTransaction.count({ where: { storeId: store.id, category: UNCATEGORIZED } }),
    prisma.categoryRule.findMany({ where: { storeId: store.id }, orderBy: { match: "asc" } }),
  ]);
  const q = (p: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const all = { m: month, y: year, c: cat || null, a: sp.a ?? null, ...p };
    for (const [k, v] of Object.entries(all)) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `?${s}` : "?";
  };
  const shown = txs.reduce((s, t) => s + t.amount, 0);

  return (
    <div className="grid" style={{ maxWidth: 1100 }}>
      <div className="row"><h1>Bank transactions</h1></div>
      <FinanceTabs on="/app/finance/bank" />

      <div className="grid g2" style={{ alignItems: "start" }}>
        <StatementUpload accounts={accounts.map((a) => ({ id: a.id, name: a.name }))} />
        <div className="grid">
          <div className="card">
            <h2>Your accounts</h2>
            {accounts.length ? (
              <table><tbody>{accounts.map((a) => (
                <tr key={a.id}>
                  <td><Link className="rowlink" href={q({ a: a.id })}>{a.name}</Link><div className="small mut">{a._count.transactions} transactions{a.lastImportAt ? ` · last upload ${fmtDateTime(a.lastImportAt)}` : ""}</div></td>
                  <td className="num">
                    <details><summary className="small mut" style={{ cursor: "pointer" }}>Remove</summary>
                      <form action={deleteAccount} style={{ marginTop: 6 }}><input type="hidden" name="id" value={a.id} /><button className="sm danger">Remove account and its {a._count.transactions} transactions</button></form>
                    </details>
                  </td>
                </tr>
              ))}</tbody></table>
            ) : <p className="empty">No accounts yet. Upload your first statement.</p>}
          </div>
          <div className="card">
            <div className="row"><h2>Connect your bank automatically</h2><span className="soon">Coming soon</span></div>
            <p className="small mut" style={{ marginBottom: 0 }}>Soon you'll be able to link your bank securely (through Plaid, which most banks use) so transactions arrive every day without uploading files. Your bank login is never stored in Repairportal.</p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <h2>{cat || "All transactions"}{month ? ` · ${fmtDayKey(`${month}-01`, { month: "long", year: "numeric" })}` : year ? ` · ${year}` : ""}{sp.a ? ` · ${accounts.find((a) => a.id === sp.a)?.name ?? ""}` : ""}</h2>
          <span className="sp" />
          {review > 0 && cat !== UNCATEGORIZED && <Link className="btn sm pri" href={`?c=${encodeURIComponent(UNCATEGORIZED)}`}>{review} need a category</Link>}
        </div>
        <div className="row" style={{ marginBottom: 10 }}>
          {month && <><Link className="btn sm" href={q({ m: addMonths(`${month}-01`, -1).slice(0, 7) })}>‹</Link><Link className="btn sm" href={q({ m: addMonths(`${month}-01`, 1).slice(0, 7) })}>›</Link></>}
          <form className="row" style={{ gap: 6 }}>
            {sp.a && <input type="hidden" name="a" value={sp.a} />}
            <input type="month" name="m" defaultValue={month ?? ""} aria-label="Month" style={{ width: 170, minHeight: 34, padding: "4px 8px" }} />
            <select name="c" defaultValue={cat} aria-label="Category" style={{ width: 230, minHeight: 34, padding: "4px 8px" }}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}</select>
            <button className="sm">Show</button>
          </form>
          {(month || year || cat || sp.a) && <Link className="small" href="/app/finance/bank">Clear filters</Link>}
        </div>
        {txs.length ? (
          <div className="scroll">
            <table>
              <thead><tr><th>Date</th><th>Description</th><th className="num">Amount</th><th>Category</th></tr></thead>
              <tbody>{txs.map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDayKey(t.day, { month: "short", day: "numeric", year: "numeric" })}</td>
                  <td>{t.description}{accounts.length > 1 && <div className="small mut">{t.account.name}</div>}</td>
                  <td className="num" style={{ color: t.amount > 0 ? "var(--good)" : undefined }}>{t.amount > 0 ? "+" : ""}{m(t.amount)}</td>
                  <td><CategoryPicker key={t.category} id={t.id} category={t.category} match={merchantKey(t.description)} /></td>
                </tr>
              ))}</tbody>
            </table>
            <p className="small mut">{total > LIMIT ? `Showing the newest ${LIMIT} of ${total}. Pick a month to see the rest. ` : `${total} transaction${total === 1 ? "" : "s"}. `}Net {m(shown)}.</p>
          </div>
        ) : <p className="empty">{accounts.length ? "No transactions match." : "Upload a statement to see transactions here."}</p>}
      </div>

      {rules.length > 0 && (
        <div className="card">
          <h2>Saved category choices</h2>
          <p className="small mut" style={{ marginTop: 0 }}>When a description contains these words, it gets that category automatically.</p>
          <table><tbody>{rules.map((r) => (
            <tr key={r.id}><td>“{r.match}”</td><td>{r.category}</td><td className="num"><form action={deleteRule}><input type="hidden" name="id" value={r.id} /><button className="sm ghost danger">Forget</button></form></td></tr>
          ))}</tbody></table>
        </div>
      )}
    </div>
  );
}
