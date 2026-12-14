"use client";
import { useActionState, useEffect, useRef } from "react";
import { sendTextAction } from "@/app/actions/phone";

/** Reply box under a text conversation. */
export default function PhoneTextForm({ to, customerId, ticketId, placeholder }: { to: string; customerId?: string | null; ticketId?: string | null; placeholder?: string }) {
  const [state, action, pending] = useActionState(sendTextAction, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="row" style={{ flexWrap: "nowrap", alignItems: "flex-end", marginTop: 10 }}>
      <input type="hidden" name="to" value={to} />
      {customerId && <input type="hidden" name="customerId" value={customerId} />}
      {ticketId && <input type="hidden" name="ticketId" value={ticketId} />}
      <textarea name="body" placeholder={placeholder ?? "Type a text…"} style={{ minHeight: 44 }} required aria-label="Text message" />
      <div className="grid" style={{ gap: 4 }}>
        <button className="sm pri" disabled={pending}>{pending ? "Sending…" : "Send"}</button>
        {state?.error && <span className="err small">{state.error}</span>}
      </div>
    </form>
  );
}
