"use client";
import { useActionState } from "react";
import { saveCustomer } from "@/app/actions/shop";
type C = { id: string; name: string; phone: string; email: string; notes: string };
export default function CustomerForm({ c }: { c?: C }) {
  const [state, action, pending] = useActionState(saveCustomer, undefined);
  return (
    <form action={action} className="card grid">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid g3">
        <label>Name<input name="name" defaultValue={c?.name} /></label>
        <label>Phone<input name="phone" type="tel" defaultValue={c?.phone} /></label>
        <label>Email<input name="email" type="email" defaultValue={c?.email} /></label>
      </div>
      <label>Notes<textarea name="notes" defaultValue={c?.notes} placeholder="Preferences, business account, etc." /></label>
      <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span className="small" style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>Save</button></div>
    </form>
  );
}
