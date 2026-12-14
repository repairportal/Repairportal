import Link from "next/link";
import Brand from "@/components/Brand";
import { getSession } from "@/lib/auth";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  return (
    <>
      <div className="herowrap" style={{ borderBottom: 0 }}><div className="site">
        <nav className="snav">
          <Brand />
          <div className="links">
            <Link href="/#features" className="hide">Features</Link>
            <Link href="/pricing">Pricing</Link>
            {s ? (
              <Link href="/app" className="btn pri">Open your shop</Link>
            ) : (
              <>
                <Link href="/login">Log in</Link>
                <Link href="/signup" className="btn pri">Start free trial</Link>
              </>
            )}
          </div>
        </nav>
      </div></div>
      {children}
      <footer className="site foot2">
        <div className="row"><span>© {new Date().getFullYear()} Repairportal</span><span className="sp" /><Link href="/pricing">Pricing</Link><Link href="/login">Log in</Link></div>
      </footer>
    </>
  );
}
