import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStore } from "@/lib/auth";
import FinanceTabs from "@/components/FinanceTabs";
import { bankTotals, posIncome } from "@/lib/financeData";
import { money } from "@/lib/format";
import { UNCATEGORIZED } from "@/lib/finance";
import { addMonths, fmtDayKey, monthStartKey, todayKey } from "@/lib/time";

export const metadata = { title: "Income and expenses" };
export const dynamic = "force-dynamic";

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export default async function Finance({ searchParams }: { searchParams: Promise<{ m?: string; y?: string }> }) {
  const { store } = await requireStore(["OWNER"]);
  const sp = await searchParams;
  const tz = store.timezone;
  const thisMonth = monthStartKey(todayKey(tz));
  const year = sp.y && /^\d{4}$/.test(sp.y) ? sp.y : null;
  const from = year ? `${year}-01-01` : sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? `${sp.m}-01` : thisMonth;
  const to = year ? `${+year + 1}-01-01` : addMonths(from, 1);
  const label = year ?? fmtDayKey(from, { month: "long", year: "numeric" });
  const m = (v: number) => money(v, store.currency);

  const trendMonths = Array.from({ length: 6 }, (_, i) => addMonths(year ? `${year}-12-01` : from, i - 5));
  const [pos, bank, accounts, trend] = await Promise.all([
    posIncome(store, from, to),
    bankTotals(store.id, from, to),
    prisma.bankAccount.count({ where: { storeId: store.id } }),
    Promise.all(trendMonths.map(async (k) => {
      const [p, b] = await Promise.all([posIncome(store, k, addMonths(k, 1)), bankTotals(store.id, k, addMonths(k, 1))]);
      const inc = p.repairs + p.products + sum(b.income);
      const exp = sum(b.expense) + b.reviewOut;
      return { k, inc, exp };
    })),
  ]);

  const income = pos.repairs + pos.products + sum(bank.income);
  const expenseRows = Object.entries(bank.expense).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
  const expenses = sum(bank.expense) + bank.reviewOut;
  const profit = income - expenses;
  const prev = year ? `?y=${+year - 1}` : `?m=${addMonths(from, -1).slice(0, 7)}`;
  const next = year ? `?y=${+year + 1}` : `?m=${to.slice(0, 7)}`;

  return (
    <div className="grid" style={{ maxWidth: 1000 }}>
      <div className="row"><h1>Income and expenses</h1></div>
      <FinanceTabs on="/app/finance" />
      <div className="row">
        <Link className="btn sm" href={prev}>‹</Link><b style={{ minWidth: 130, textAlign: "center" }}>{label}</b><Link className="btn sm" href={next}>›</Link>
        <span className="sp" />
        {year ? <Link className="btn sm" href="/app/finance">By month</Link> : <Link className="btn sm" href={`?y=${from.slice(0, 4)}`}>Whole year {from.slice(0, 4)}</Link>}
      </div>

      {!accounts && <div className="warn">Expenses come from your bank. <Link href="/app/finance/bank">Upload a bank statement</Link> to see them here. Income from your register and tickets already shows.</div>}
      {bank.reviewCount > 0 && <div className="warn">{bank.reviewCount} bank transaction{bank.reviewCount === 1 ? " needs" : "s need"} a category. <Link href={`/app/finance/bank?c=${encodeURIComponent(UNCATEGORIZED)}&m=${from.slice(0, 7)}`}>Sort them now</Link>.</div>}

      {bank.deposits > 0 && pos.taken < bank.deposits / 2 && <div className="warn">Your bank received {m(bank.deposits)} in card and cash deposits, but Repairportal only recorded {m(pos.taken)} in sales this period. If you still take some payments in another system, change those deposits to “Other income” on the <Link href={`/app/finance/bank?c=${encodeURIComponent("Card and cash deposits")}`}>bank transactions</Link> page so they count.</div>}
      <div className="kpis">
        <div className="kpi"><span>Income</span><b>{m(income)}</b></div>
        <div className="kpi"><span>Expenses</span><b>{m(expenses)}</b></div>
        <div className="kpi hot"><span>{profit >= 0 ? "Profit" : "Loss"}</span><b style={profit < 0 ? { color: "var(--bad)" } : undefined}>{m(profit)}</b></div>
        <div className="kpi"><span>Sales tax collected (owed to the state)</span><b>{m(pos.tax)}</b></div>
      </div>

      <div className="card scroll">
        <table>
          <tbody>
            <tr><th colSpan={2}>Income</th></tr>
            <tr><td>Repairs (paid tickets)</td><td className="num">{m(pos.repairs)}</td></tr>
            <tr><td>Products sold at the register</td><td className="num">{m(pos.products)}</td></tr>
            {Object.entries(bank.income).filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>{k} <span className="small mut">(bank)</span></td><td className="num">{m(v)}</td></tr>)}
            <tr><td><b>Total income</b></td><td className="num"><b>{m(income)}</b></td></tr>
            <tr><th colSpan={2} style={{ paddingTop: 18 }}>Expenses</th></tr>
            {expenseRows.map(([k, v]) => <tr key={k}><td><Link className="rowlink" style={{ fontWeight: 400 }} href={`/app/finance/bank?c=${encodeURIComponent(k)}&${year ? `y=${year}` : `m=${from.slice(0, 7)}`}`}>{k}</Link></td><td className="num">{m(v)}</td></tr>)}
            {bank.reviewOut > 0 && <tr><td><Link className="rowlink" style={{ color: "var(--bad)" }} href={`/app/finance/bank?c=${encodeURIComponent(UNCATEGORIZED)}`}>Money out that needs a category</Link></td><td className="num">{m(bank.reviewOut)}</td></tr>}
            {!expenseRows.length && !bank.reviewOut && <tr><td colSpan={2} className="empty">No expenses for this period yet.</td></tr>}
            <tr><td><b>Total expenses</b></td><td className="num"><b>{m(expenses)}</b></td></tr>
            <tr><td style={{ fontSize: 18 }}><b>{profit >= 0 ? "Profit" : "Loss"}</b></td><td className="num" style={{ fontSize: 18 }}><b>{m(profit)}</b></td></tr>
          </tbody>
        </table>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Last 6 months</h2>
          <table>
            <thead><tr><th>Month</th><th className="num">Income</th><th className="num">Expenses</th><th className="num">Profit</th></tr></thead>
            <tbody>{trend.map((t) => (
              <tr key={t.k}><td><Link className="rowlink" href={`?m=${t.k.slice(0, 7)}`}>{fmtDayKey(t.k, { month: "short", year: "numeric" })}</Link></td><td className="num">{m(t.inc)}</td><td className="num">{m(t.exp)}</td><td className="num" style={t.inc - t.exp < 0 ? { color: "var(--bad)" } : undefined}>{m(t.inc - t.exp)}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <div className="card small">
          <h2>Not counted as income or expense</h2>
          <table><tbody>
            <tr><td>Card and cash deposits <div className="mut">Already counted as repairs and register sales above</div></td><td className="num">{m(bank.deposits)}</td></tr>
            {Object.entries(bank.excluded).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{m(v)}</td></tr>)}
            <tr><td>Sales tax you collected <div className="mut">Belongs to the state, so it is not income</div></td><td className="num">{m(pos.tax)}</td></tr>
            {bank.reviewIn > 0 && <tr><td>Money in that needs a category</td><td className="num">{m(bank.reviewIn)}</td></tr>}
          </tbody></table>
          <p className="mut" style={{ marginBottom: 0 }}>Income is what customers paid through Repairportal, minus sales tax. Expenses are money out of your bank by category. Your accountant may adjust this (for example for inventory you haven't used yet).</p>
        </div>
      </div>
    </div>
  );
}
