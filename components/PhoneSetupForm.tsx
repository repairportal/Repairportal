"use client";
import { useActionState } from "react";
import { savePhoneLine } from "@/app/actions/phone";

type L = { accountSid: string; number: string; ringTo: string; ringSeconds: number; aiAnswer: boolean; hours: string; aiNotes: string; alertTo: string } | null;

export default function PhoneSetupForm({ line, disabled, aiReady }: { line: L; disabled: boolean; aiReady: boolean }) {
  const [state, action, pending] = useActionState(savePhoneLine, undefined);
  return (
    <form action={action} className="card grid">
      <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }} className="grid">
        <h2>{line ? "Phone number" : "Connect your phone number"}</h2>
        <p className="small mut" style={{ margin: 0 }}>Copy these from your Twilio account home page (console.twilio.com). We keep the Auth Token encrypted.</p>
        <div className="grid g3">
          <label>Account SID<input name="accountSid" defaultValue={line?.accountSid} placeholder="AC…" autoComplete="off" required /></label>
          <label>Auth Token<input name="authToken" type="password" placeholder={line ? "Saved. Paste to change" : ""} autoComplete="off" required={!line} /></label>
          <label>Shop phone number<input name="number" defaultValue={line?.number} placeholder="+1 555 123 4567" required /></label>
        </div>
        <h2 style={{ marginTop: 8 }}>Incoming calls</h2>
        <div className="grid g3">
          <label>Phones to ring<input name="ringTo" defaultValue={line?.ringTo} placeholder="Counter phone, owner cell" /><span className="small mut">Separate numbers with commas. They all ring at once.</span></label>
          <label>Ring for (seconds)<input name="ringSeconds" type="number" min="5" max="60" defaultValue={line?.ringSeconds ?? 20} /></label>
          <label>Text alerts to<input name="alertTo" defaultValue={line?.alertTo} placeholder="Owner cell" /><span className="small mut">Missed calls, voicemails and messages are texted here.</span></label>
        </div>
        <label className="row" style={{ gap: 8 }}><input type="checkbox" name="aiAnswer" defaultChecked={line?.aiAnswer ?? true} style={{ width: "auto" }} /> When nobody answers, let the AI receptionist pick up{!aiReady && <span className="small mut"> (turns on once AI is set up for your account; until then callers get voicemail)</span>}</label>
        <div className="grid g2">
          <label>Opening hours (the AI reads these to callers)<textarea name="hours" defaultValue={line?.hours} placeholder={"Mon–Fri 10am–7pm\nSat 10am–5pm\nSun closed"} /></label>
          <label>Anything else the AI should know<textarea name="aiNotes" defaultValue={line?.aiNotes} placeholder="Walk-ins welcome. Most screen repairs take 1 hour. 90-day warranty. Free parking behind the store." /></label>
        </div>
        <div className="row">{state?.error && <span className="err">{state.error}</span>}{state?.ok && <span style={{ color: "var(--good)" }}>{state.ok}</span>}<span className="sp" /><button className="pri" disabled={pending}>{pending ? "Checking with Twilio…" : line ? "Save" : "Connect"}</button></div>
      </fieldset>
    </form>
  );
}
