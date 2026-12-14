"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, signup } from "@/app/actions/auth";

export function SignupForm({ plan }: { plan?: string }) {
  const [state, action, pending] = useActionState(signup, undefined);
  return (
    <form action={action} className="card grid">
      <h1 style={{ fontSize: 30 }}>Start your free trial</h1>
      <p className="mut" style={{ margin: 0 }}>Set up your shop in under a minute. No card needed.</p>
      <input type="hidden" name="plan" value={plan ?? ""} />
      <label>Shop name<input name="store" required autoComplete="organization" /></label>
      <label>Your name<input name="name" required autoComplete="name" /></label>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="pri" disabled={pending}>{pending ? "Creating your shop…" : "Create my shop"}</button>
      <p className="small mut" style={{ margin: 0 }}>Already have an account? <Link href="/login">Log in</Link></p>
    </form>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="card grid">
      <h1 style={{ fontSize: 30 }}>Log in</h1>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <button className="pri" disabled={pending}>{pending ? "Logging in…" : "Log in"}</button>
      <p className="small mut" style={{ margin: 0 }}>New to Repairportal? <Link href="/signup">Start a free trial</Link></p>
    </form>
  );
}
