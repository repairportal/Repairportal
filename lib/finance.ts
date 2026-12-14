/**
 * Finance: bank categories, auto-categorizing and statement CSV parsing.
 * Amounts are integer cents: money in is positive, money out is negative.
 */

/** income = counts as income; sales = card/cash deposits already counted from the register;
 *  expense = counts as an expense; excluded = moves money but is not profit or loss. */
export type CatKind = "income" | "sales" | "expense" | "excluded" | "review";

export const UNCATEGORIZED = "Needs a category";

export const CATEGORIES: { name: string; kind: CatKind }[] = [
  { name: UNCATEGORIZED, kind: "review" },
  { name: "Card and cash deposits", kind: "sales" },
  { name: "Other income", kind: "income" },
  { name: "Parts and inventory", kind: "expense" },
  { name: "Rent", kind: "expense" },
  { name: "Payroll", kind: "expense" },
  { name: "Utilities", kind: "expense" },
  { name: "Phone and internet", kind: "expense" },
  { name: "Software and subscriptions", kind: "expense" },
  { name: "Marketing and ads", kind: "expense" },
  { name: "Bank and card fees", kind: "expense" },
  { name: "Insurance", kind: "expense" },
  { name: "Shipping and postage", kind: "expense" },
  { name: "Shop supplies", kind: "expense" },
  { name: "Vehicle and travel", kind: "expense" },
  { name: "Meals", kind: "expense" },
  { name: "Taxes and licenses", kind: "expense" },
  { name: "Professional services", kind: "expense" },
  { name: "Repairs and maintenance", kind: "expense" },
  { name: "Other expense", kind: "expense" },
  { name: "Sales tax payment", kind: "excluded" },
  { name: "Transfer between accounts", kind: "excluded" },
  { name: "Owner draw", kind: "excluded" },
  { name: "Owner contribution", kind: "excluded" },
  { name: "Loan", kind: "excluded" },
];
const KIND = new Map(CATEGORIES.map((c) => [c.name, c.kind]));
export const kindOf = (category: string): CatKind => KIND.get(category) ?? "expense";
export const isCategory = (c: string) => KIND.has(c);

/** Built-in guesses, checked in order. Store rules (from staff fixes) win over these. */
const GUESSES: [string, string[]][] = [
  ["Transfer between accounts", ["transfer to", "transfer from", "online transfer", "xfer", "internal transfer"]],
  ["Owner draw", ["owner draw", "owners draw"]],
  ["Loan", ["sba loan", "loan payment", "kabbage", "ondeck", "bluevine loan"]],
  ["Sales tax payment", ["sales tax", "dept of revenue", "department of revenue", "dept revenue", "comptroller", "tax commission"]],
  ["Payroll", ["gusto", "adp ", "adp-", "paychex", "payroll", "intuit pyrl", "rippling"]],
  ["Card and cash deposits", ["square inc", "sq *dep", "stripe transfer", "stripe payout", "clover", "shopify payout", "heartland", "bankcard", "merchant dep", "merch dep", "card settlement", "settlement", "cash deposit", "branch deposit", "atm deposit", "repairshopr payments", "paypal transfer"]],
  ["Parts and inventory", ["mobilesentrix", "mobile sentrix", "phonelcdparts", "phone lcd parts", "cell phone parts", "cpp express", "injured gadgets", "mobile defenders", "ifixit", "wholesale gadget", "parts4cells"]],
  ["Meals", ["doordash", "uber eats", "ubereats", "grubhub", "mcdonald", "starbucks", "chipotle", "dunkin", "subway", "restaurant", "pizza", "chick-fil-a", "wendy"]],
  ["Vehicle and travel", ["uber", "lyft", "shell oil", "exxon", "chevron", "sunoco", "bp#", "speedway", "marathon petro", "parking", "airline", "delta air", "american air", "hotel", "marriott", "hilton"]],
  ["Rent", [" rent", " lease", "property mgmt", "property management", "realty"]],
  ["Utilities", ["electric", "energy", "power co", "water", "sewer", "gas co", "con ed", "coned", "pg&e", "fpl ", "duke energy", "national grid", "dominion", "waste management"]],
  ["Phone and internet", ["comcast", "xfinity", "verizon", "at&t", "att*", "t-mobile", "tmobile", "spectrum", "cox comm", "optimum", "frontier", "ringcentral", "twilio"]],
  ["Marketing and ads", ["facebk", "facebook", "meta ads", "google ads", "googleads", "yelp", "instagram", "tiktok ads", "vistaprint", "nextdoor"]],
  ["Software and subscriptions", ["repairshopr", "quickbooks", "intuit", "google", "gsuite", "microsoft", "adobe", "dropbox", "zoom.us", "canva", "apple.com", "icloud", "shopify", "vercel", "godaddy", "squarespace", " wix ", "netflix", "spotify"]],
  ["Insurance", ["insurance", "geico", "state farm", "progressive", "allstate", "hiscox", "next insur", "the hartford", "liberty mutual"]],
  ["Shipping and postage", ["usps", "ups ", "ups*", "fedex", "dhl", "shipstation", "stamps.com", "pirate ship", "pirateship"]],
  ["Shop supplies", ["amazon", "amzn", "staples", "office depot", "home depot", "lowe's", "lowes", "walmart", "costco", "sam's club", " target "]],
  ["Professional services", [" cpa ", "accounting", "bookkeep", "attorney", "law office", "legal"]],
  ["Taxes and licenses", [" irs ", "irs usataxpymt", "usataxpymt", "license", "permit", "secretary of state"]],
  ["Bank and card fees", ["service charge", "monthly fee", "maintenance fee", "overdraft", " nsf", "wire fee", "atm fee", " fee"]],
];

export type Rule = { match: string; category: string };

/** Pick a category: store rules first (longest match wins), then built-in guesses. */
export function categorize(description: string, amount: number, rules: Rule[]) {
  const d = " " + description.toLowerCase().replace(/\s+/g, " ") + " ";
  const rule = rules.filter((r) => r.match && d.includes(r.match.toLowerCase())).sort((a, b) => b.match.length - a.match.length)[0];
  if (rule) return { category: rule.category, source: "rule" };
  for (const [cat, words] of GUESSES) {
    const kind = kindOf(cat);
    // Deposits can't be expenses and payments out can't be income.
    if (amount > 0 && kind === "expense" && cat !== "Bank and card fees") continue;
    if (amount < 0 && (kind === "sales" || kind === "income")) continue;
    if (words.some((w) => d.includes(w))) return { category: cat, source: "auto" };
  }
  return { category: UNCATEGORIZED, source: "auto" };
}

/** A short merchant name from a bank description, used as the "always" rule. */
export function merchantKey(description: string) {
  const words = description
    .toLowerCase()
    .replace(/(pos|debit|credit|card|purchase|recurring|payment|ach|withdrawal|deposit|checkcard|visa|mc)\b/g, " ")
    .replace(/[0-9#*/\\.:_-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
  // The key must appear in the description as written, so later lines from the same merchant match it.
  const d = description.toLowerCase().replace(/\s+/g, " ");
  const two = words.slice(0, 2).join(" ");
  if (two.length >= 3 && d.includes(two)) return two;
  if (words[0] && words[0].length >= 3 && d.includes(words[0])) return words[0];
  return "";
}

/* ---------------- statement CSV ---------------- */

/** Split CSV text into rows (handles quotes, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Parse a bank date to "YYYY-MM-DD" (US month/day order). */
export function parseBankDate(v: string): string | null {
  const s = v.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (+m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return null;
    return `${y}-${pad(+m[1])}-${pad(+m[2])}`;
  }
  m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/.exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return `${m[3]}-${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(+m[2])}`;
  return null;
}

/** "$1,234.56" → 123456, "(12.00)" → -1200, "12.00-" → -1200. Blank → null. */
export function parseBankAmount(v: string): number | null {
  let s = v.trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith("-")) { neg = true; s = s.slice(0, -1); }
  if (s.startsWith("-")) { neg = !neg; s = s.slice(1); }
  s = s.replace(/[$,\s]/g, "").replace(/^\+/, "");
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const c = Math.round(parseFloat(s) * 100);
  return neg ? -c : c;
}

export type ParsedTx = { day: string; description: string; amount: number };

/** Column for the first name that matches (exact names before partial ones). */
const find = (head: string[], names: string[]) => {
  for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; }
  for (const n of names) { const i = head.findIndex((h) => h.includes(n)); if (i >= 0) return i; }
  return -1;
};

/** Read a bank statement CSV. Works with a single Amount column, or separate Debit/Credit columns. */
export function parseStatement(text: string): { rows: ParsedTx[]; skipped: number; error?: string } {
  const all = parseCsv(text);
  // The header is the first row that has a date-like and an amount-like column name.
  const hi = all.findIndex((r) => {
    const h = r.map((x) => x.trim().toLowerCase());
    return h.some((x) => x.includes("date")) && h.some((x) => /amount|debit|credit|withdraw|deposit/.test(x));
  });
  if (hi < 0) return { rows: [], skipped: 0, error: "Could not find the column names (Date, Description, Amount) in this file. Download the CSV version of your statement from your bank's website." };
  const head = all[hi].map((x) => x.trim().toLowerCase());
  const iDate = find(head, ["transaction date", "posting date", "posted date", "date"]);
  const iDesc = find(head, ["description", "payee", "memo", "details", "name", "merchant", "transaction"]);
  const iAmt = head.findIndex((h) => h === "amount" || (h.includes("amount") && !h.includes("balance")));
  const iDebit = find(head, ["debit", "withdrawal", "money out", "paid out"]);
  const iCredit = find(head, ["credit", "deposit", "money in", "paid in"]);
  const iType = head.findIndex((h) => h === "type" || h === "transaction type" || h === "credit/debit" || h === "details");
  if (iDate < 0 || iDesc < 0 || (iAmt < 0 && iDebit < 0 && iCredit < 0)) return { rows: [], skipped: 0, error: "This file needs Date, Description and Amount columns." };

  const body = all.slice(hi + 1);
  const amountsAllPositive = iAmt >= 0 && body.every((r) => (parseBankAmount(r[iAmt] ?? "") ?? 0) >= 0);
  const rows: ParsedTx[] = [];
  let skipped = 0;
  for (const r of body) {
    const day = parseBankDate(r[iDate] ?? "");
    const description = (r[iDesc] ?? "").trim().replace(/\s+/g, " ");
    let amount: number | null = null;
    if (iAmt >= 0) {
      amount = parseBankAmount(r[iAmt] ?? "");
      // Some banks list every amount as positive with a Type column saying debit or credit.
      if (amount !== null && amountsAllPositive && iType >= 0 && iType !== iDesc && /debit|withdraw|dr\b|payment|purchase/i.test(r[iType] ?? "")) amount = -amount;
    }
    if (amount === null) {
      const out = iDebit >= 0 ? parseBankAmount(r[iDebit] ?? "") : null;
      const inn = iCredit >= 0 ? parseBankAmount(r[iCredit] ?? "") : null;
      if (out !== null || inn !== null) amount = (inn ? Math.abs(inn) : 0) - (out ? Math.abs(out) : 0);
    }
    if (!day || !description || amount === null || amount === 0) { skipped++; continue; }
    rows.push({ day, description: description.slice(0, 200), amount });
  }
  return { rows, skipped };
}

/** Stable id for a statement line so uploading the same file twice adds nothing.
 *  `n` counts identical lines in the same file, so two identical coffees both stay. */
export const fingerprint = (t: ParsedTx, n: number) => `${t.day}|${t.amount}|${t.description.toLowerCase()}|${n}`;
