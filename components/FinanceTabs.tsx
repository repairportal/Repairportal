import Link from "next/link";

const TABS = [["/app/finance", "Income and expenses"], ["/app/finance/bank", "Bank transactions"]] as const;

export default function FinanceTabs({ on }: { on: string }) {
  return (
    <div className="tabs" style={{ width: "fit-content", maxWidth: "100%", overflowX: "auto" }}>
      {TABS.map(([href, label]) => <Link key={href} href={href} className={on === href ? "on" : ""} style={{ whiteSpace: "nowrap" }}>{label}</Link>)}
    </div>
  );
}
