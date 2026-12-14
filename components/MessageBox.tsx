"use client";
import { useState } from "react";
export default function MessageBox({ phone, templates, initial }: { phone: string; templates: string[][]; initial: number }) {
  const [i, setI] = useState(initial);
  const [text, setText] = useState(templates[initial][1]);
  const [copied, setCopied] = useState(false);
  return (
    <div className="card">
      <div className="row"><h3>Message customer</h3><span className="sp" /><span className="small mut">{phone || "No phone on file"}</span></div>
      <div className="chips" style={{ margin: "10px 0" }}>{templates.map(([l, v], k) => <button type="button" key={l} className={"chip" + (k === i ? " pri" : "")} onClick={() => { setI(k); setText(v); }}>{l}</button>)}</div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 90 }} />
      <div className="row" style={{ marginTop: 8 }}>
        <span className="small mut">Automatic texting arrives with the phone module.</span><span className="sp" />
        {phone && <a className="btn sm" href={`sms:${phone.replace(/\D/g, "")}?body=${encodeURIComponent(text)}`}>Open in Messages</a>}
        <button type="button" className="sm pri" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {} }}>{copied ? "Copied" : "Copy"}</button>
      </div>
    </div>
  );
}
