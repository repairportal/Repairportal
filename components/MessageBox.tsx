"use client";
import { useActionState, useState } from "react";
import { sendTextAction } from "@/app/actions/phone";

/** Ticket page message box. Sends from the shop's number when Phone is connected; otherwise copy / open Messages. */
export default function MessageBox({ phone, templates, initial, canText, ticketId, customerId }: { phone: string; templates: string[][]; initial: number; canText?: boolean; ticketId?: string; customerId?: string }) {
  const [i, setI] = useState(initial);
  const [text, setText] = useState(templates[initial][1]);
  const [copied, setCopied] = useState(false);
  const [state, send, sending] = useActionState(sendTextAction, undefined);
  return (
    <form action={send} className="card">
      <input type="hidden" name="to" value={phone} />
      {ticketId && <input type="hidden" name="ticketId" value={ticketId} />}
      {customerId && <input type="hidden" name="customerId" value={customerId} />}
      <div className="row"><h3>Message customer</h3><span className="sp" /><span className="small mut">{phone || "No phone on file"}</span></div>
      <div className="chips" style={{ margin: "10px 0" }}>{templates.map(([l, v], k) => <button type="button" key={l} className={"chip" + (k === i ? " pri" : "")} onClick={() => { setI(k); setText(v); }}>{l}</button>)}</div>
      <textarea name="body" value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 90 }} />
      <div className="row" style={{ marginTop: 8 }}>
        {state?.error ? <span className="err small">{state.error}</span> : state?.ok ? <span className="small" style={{ color: "var(--good)" }}>Text sent from your shop number</span> : !canText && <span className="small mut">Connect your shop number under Phone to send texts from here.</span>}
        <span className="sp" />
        {!canText && phone && <a className="btn sm" href={`sms:${phone.replace(/\D/g, "")}?body=${encodeURIComponent(text)}`}>Open in Messages</a>}
        <button type="button" className="sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>{copied ? "Copied" : "Copy"}</button>
        {canText && phone && <button className="sm pri" disabled={sending}>{sending ? "Sending…" : "Send text"}</button>}
      </div>
    </form>
  );
}
