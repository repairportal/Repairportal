import Link from "next/link";
import Brand from "@/components/Brand";
import NavLinks from "@/components/NavLinks";
import { requireStore } from "@/lib/auth";
import { logout } from "@/app/actions/auth";
import { canWrite } from "@/lib/billing";

export const metadata = { title: "Shop" };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { store, user } = await requireStore();
  const trialDays = Math.ceil((store.trialEndsAt.getTime() - Date.now()) / 864e5);
  return (
    <div className="shell">
      <nav className="nav">
        <Brand href="/app" />
        <NavLinks />
        <div className="foot">
          <div style={{ fontWeight: 600, color: "#fff" }}>{store.name}</div>
          <div>{user.name}</div>
          <form action={logout}><button>Log out</button></form>
        </div>
      </nav>
      <div className="main">
        {!canWrite(store) ? (
          <div className="banner">
            {store.subStatus === "TRIALING" ? "Your free trial has ended" : "Your subscription has ended"}, so your account is read-only. You can still look up tickets and customers.{" "}
            <Link href="/app/settings/billing">Choose a plan to keep working</Link>
          </div>
        ) : store.subStatus === "TRIALING" ? (
          <div className="banner">
            Free trial: {trialDays} day{trialDays === 1 ? "" : "s"} left. <Link href="/app/settings/billing">Choose a plan</Link>
          </div>
        ) : store.subStatus === "PAST_DUE" ? (
          <div className="banner">Your last payment didn&apos;t go through. We&apos;ll retry the card, but please <Link href="/app/settings/billing">update your billing details</Link> to avoid losing access.</div>
        ) : null}
        <header className="top">
          <form action="/app/search" role="search">
            <input name="q" type="search" placeholder="Search name, phone, ticket #, IMEI, part…" aria-label="Search everything" />
          </form>
          <Link href="/app/check-in" className="btn pri">+ Check in</Link>
        </header>
        <main className="view">{children}</main>
      </div>
    </div>
  );
}
