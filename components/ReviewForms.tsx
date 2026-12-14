"use client";
import { useActionState, useState } from "react";
import { addReview, saveReviewSettings, sendTestAlert } from "@/app/actions/reviews";

const Msg = ({ s }: { s?: { error?: string; ok?: string } }) => (
  <>{s?.error && <span className="err">{s.error}</span>}{s?.ok && <span style={{ color: "var(--good)" }}>{s.ok}</span>}</>
);

export function AddReviewForm() {
  const [state, action, pending] = useActionState(addReview, undefined);
  return (
    <form action={action} className="grid">
      <div className="grid g3">
        <label>Where it was posted<select name="platform" defaultValue="google"><option value="google">Google</option><option value="yelp">Yelp</option><option value="facebook">Facebook</option><option value="manual">Somewhere else</option></select></label>
        <label>Customer name<input name="author" placeholder="Maria G." /></label>
        <label>Stars<select name="rating" defaultValue="5"><option value="5">5 stars</option><option value="4">4 stars</option><option value="3">3 stars</option><option value="2">2 stars</option><option value="1">1 star</option><option value="0">No stars</option></select></label>
      </div>
      <label>What they wrote<textarea name="text" rows={3} placeholder="Paste the review here" /></label>
      <label>Link to the review (optional)<input name="url" type="url" placeholder="https://" /></label>
      <div className="row"><Msg s={state} /><span className="sp" /><button className="pri" disabled={pending}>{pending ? "Writing a reply…" : "Add review"}</button></div>
    </form>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="sm" onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }}>
      {done ? "Copied" : "Copy reply"}
    </button>
  );
}

type S = {
  replyMode: string; autoMinStars: number; voice: string; signOff: string; alertEmail: string; alertPhone: string; alertOn: string;
  negativeMaxStars: number; requestOn: boolean; requestDelayHours: number; requestChannel: string; googleReviewUrl: string; yelpUrl: string; facebookUrl: string;
};

export function ReviewSettingsForm({ s, disabled }: { s: S; disabled: boolean }) {
  const [state, action, pending] = useActionState(saveReviewSettings, undefined);
  const [test, testAction, testing] = useActionState(sendTestAlert, undefined);
  return (
    <>
      <form action={action} className="card grid">
        <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }} className="grid">
          <h2>Replies</h2>
          <div className="grid g3">
            <label>How replies go out<select name="replyMode" defaultValue={s.replyMode}><option value="approve">I approve every reply</option><option value="auto">Answer good reviews automatically</option></select></label>
            <label>Automatic only for<select name="autoMinStars" defaultValue={String(s.autoMinStars)}><option value="5">5-star reviews</option><option value="4">4 and 5-star reviews</option></select></label>
          </div>
          <p className="small mut" style={{ margin: 0 }}>Negative reviews always wait for you, even in automatic mode.</p>
          <label>How your shop sounds<textarea name="voice" rows={3} defaultValue={s.voice} /></label>
          <label>Sign-off (optional)<input name="signOff" defaultValue={s.signOff} placeholder="– Sam, owner" /></label>

          <h2 style={{ marginTop: 8 }}>Alerts to the owner</h2>
          <div className="grid g3">
            <label>Send me an alert for<select name="alertOn" defaultValue={s.alertOn}><option value="negative">Negative reviews and feedback</option><option value="all">Every new review</option><option value="off">Nothing</option></select></label>
            <label>Negative means<select name="negativeMaxStars" defaultValue={String(s.negativeMaxStars)}><option value="1">1 star</option><option value="2">2 stars or less</option><option value="3">3 stars or less</option></select></label>
          </div>
          <div className="grid g3">
            <label>Text alerts to (mobile)<input name="alertPhone" type="tel" defaultValue={s.alertPhone} placeholder="(555) 123-4567" /></label>
            <label>Email alerts to<input name="alertEmail" type="email" defaultValue={s.alertEmail} /></label>
          </div>

          <h2 style={{ marginTop: 8 }}>Ask customers for a review</h2>
          <label className="row" style={{ gap: 8 }}><input type="checkbox" name="requestOn" defaultChecked={s.requestOn} style={{ width: 20, minHeight: 20 }} /> Send a &quot;How did we do?&quot; message after a repair is picked up</label>
          <div className="grid g3">
            <label>Send it by<select name="requestChannel" defaultValue={s.requestChannel}><option value="sms">Text message</option><option value="email">Email</option><option value="both">Text and email</option></select></label>
            <label>Hours after pickup<input name="requestDelayHours" type="number" min="0" max="72" defaultValue={s.requestDelayHours} /></label>
          </div>
          <p className="small mut" style={{ margin: 0 }}>Every customer sees your review links and can also send you a private note. Each customer is asked at most once every 90 days.</p>
          <div className="grid g3">
            <label>Your Google review link<input name="googleReviewUrl" type="url" defaultValue={s.googleReviewUrl} placeholder="https://g.page/r/…/review" /></label>
            <label>Your Yelp page<input name="yelpUrl" type="url" defaultValue={s.yelpUrl} placeholder="https://www.yelp.com/biz/…" /></label>
            <label>Your Facebook page<input name="facebookUrl" type="url" defaultValue={s.facebookUrl} placeholder="https://facebook.com/…" /></label>
          </div>
          <div className="row"><Msg s={state} /><span className="sp" /><button className="pri" disabled={pending}>Save</button></div>
        </fieldset>
      </form>
      {!disabled && (
        <form action={testAction} className="row">
          <Msg s={test} /><span className="sp" /><button disabled={testing}>Send me a test alert</button>
        </form>
      )}
    </>
  );
}
