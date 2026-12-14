"use client";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { kioskPunch } from "@/app/actions/timeclock";

type Person = { id: string; name: string; hasPin: boolean; inSince: string };

export default function TimeKiosk({ people }: { people: Person[] }) {
  const [state, action, pending] = useActionState(kioskPunch, undefined);
  const [who, setWho] = useState<Person | null>(null);
  const [pin, setPin] = useState("");
  const router = useRouter();

  useEffect(() => {
    if (state?.ok) {
      setWho(null);
      setPin("");
      router.refresh();
      const t = setTimeout(() => router.refresh(), 4000);
      return () => clearTimeout(t);
    }
    if (state?.error) setPin("");
  }, [state, router]);

  if (!who)
    return (
      <>
        {state?.ok && <div className="card" style={{ borderColor: "var(--good)", fontSize: 18, fontWeight: 600, textAlign: "center" }}>{state.ok}</div>}
        <div className="grid g3">
          {people.map((p) => (
            <button key={p.id} type="button" onClick={() => setWho(p)} className="card" style={{ minHeight: 96, display: "grid", gap: 4, textAlign: "center" }}>
              <b style={{ fontSize: 18 }}>{p.name}</b>
              <span className="small mut">{p.inSince ? `Clocked in at ${p.inSince}` : "Clocked out"}</span>
            </button>
          ))}
        </div>
      </>
    );

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];
  return (
    <form action={action} className="card grid" style={{ maxWidth: 360, margin: "0 auto", justifyItems: "center", textAlign: "center" }}>
      <input type="hidden" name="membershipId" value={who.id} />
      <h2>{who.name}</h2>
      <div className="mut small">{who.inSince ? `Clocking out (in since ${who.inSince})` : "Clocking in"}</div>
      {!who.hasPin && <div className="warn">No PIN set yet. Ask a manager to set one.</div>}
      <input name="pin" value={pin} readOnly inputMode="none" aria-label="PIN" type="password" style={{ textAlign: "center", fontSize: 28, letterSpacing: 10, maxWidth: 220 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 72px)", gap: 8 }}>
        {keys.map((k, i) =>
          k ? (
            <button key={i} type="button" style={{ minHeight: 60, fontSize: 22 }} onClick={() => setPin((p) => (k === "⌫" ? p.slice(0, -1) : (p + k).slice(0, 6)))}>{k}</button>
          ) : <span key={i} />
        )}
      </div>
      {state?.error && <span className="err">{state.error}</span>}
      <div className="row" style={{ width: "100%" }}>
        <button type="button" className="ghost" onClick={() => { setWho(null); setPin(""); }}>Back</button>
        <span className="sp" />
        <button className="pri" disabled={pending || pin.length < 4} style={{ minWidth: 150 }}>{who.inSince ? "Clock out" : "Clock in"}</button>
      </div>
    </form>
  );
}
