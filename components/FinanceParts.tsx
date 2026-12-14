"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { setCategory, uploadStatement } from "@/app/actions/finance";
import { CATEGORIES } from "@/lib/finance";

export function StatementUpload({ accounts }: { accounts: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(uploadStatement, undefined);
  const [acct, setAcct] = useState(accounts[0]?.id ?? "new");
  useEffect(() => { if (state?.id) setAcct(state.id); }, [state]);
  return (
    <form action={action} className="card grid">
      <h2>Upload a bank statement</h2>
      <ol className="small mut" style={{ margin: 0, paddingLeft: 18 }}>
        <li>On your bank's website or app, open the account and find <b>Download</b> or <b>Export</b>.</li>
        <li>Pick a date range and choose <b>CSV</b> (sometimes called Excel or spreadsheet).</li>
        <li>Choose that file below. Uploading the same months again won't add anything twice.</li>
      </ol>
      <div className="grid g3" style={{ alignItems: "end" }}>
        <label>Account<select name="accountId" value={acct} onChange={(e) => setAcct(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}<option value="new">+ New account…</option></select></label>
        {acct === "new" ? <label>New account name<input name="newAccount" placeholder="e.g. Chase business checking" required /></label> : <span />}
        <label>Statement file (CSV)<input type="file" name="file" accept=".csv,text/csv" required /></label>
      </div>
      <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>{pending ? "Reading…" : "Upload"}</button></div>
    </form>
  );
}

export function CategoryPicker({ id, category, match }: { id: string; category: string; match: string }) {
  const f = useRef<HTMLFormElement>(null);
  return (
    <form ref={f} action={setCategory} style={{ display: "grid", gap: 2, minWidth: 190 }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="match" value={match} />
      <select name="category" defaultValue={category} onChange={() => f.current?.requestSubmit()} aria-label="Category" style={{ minHeight: 34, padding: "4px 8px", fontSize: 14 }}>
        {CATEGORIES.map((c) => <option key={c.name}>{c.name}</option>)}
      </select>
      {match.length >= 3 && <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" name="remember" defaultChecked style={{ width: 16, minHeight: 16, height: 16, margin: 0 }} />Same for all “{match}”</label>}
    </form>
  );
}
