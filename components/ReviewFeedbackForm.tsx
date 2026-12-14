"use client";
import { useActionState, useState } from "react";
import { submitFeedback } from "@/app/actions/feedback";

export default function ReviewFeedbackForm({ token, links }: { token: string; links: { label: string; href: string }[] }) {
  const [state, action, pending] = useActionState(submitFeedback, undefined);
  const [rating, setRating] = useState(0);
  if (state?.ok)
    return (
      <div className="grid" style={{ textAlign: "center" }}>
        <h2>Thank you!</h2>
        <p className="mut">Your feedback went straight to the owner.</p>
        {links.length > 0 && <p>Would you also share your experience publicly? It really helps a local shop.</p>}
        <div className="grid">{links.map((l) => <a key={l.href} className="btn pri" href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>)}</div>
      </div>
    );
  return (
    <form action={action} className="grid">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="rating" value={rating || ""} />
      <div className="row" style={{ justifyContent: "center", gap: 4 }} role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}
            style={{ fontSize: 40, lineHeight: 1, background: "none", border: 0, padding: 4, minHeight: 0, color: n <= rating ? "#f5a623" : "var(--line)", cursor: "pointer" }}>★</button>
        ))}
      </div>
      <label>Anything you'd like the owner to know? (optional)<textarea name="feedback" rows={4} /></label>
      {state?.error && <span className="err">{state.error}</span>}
      <button className="pri" disabled={pending}>Send</button>
      {links.length > 0 && (
        <div className="grid small" style={{ textAlign: "center" }}>
          <span className="mut">Or review us publicly:</span>
          <div className="row" style={{ justifyContent: "center" }}>{links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>)}</div>
        </div>
      )}
    </form>
  );
}
