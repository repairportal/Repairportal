import Link from "next/link";

const TABS = [
  ["/app/time", "Time clock", false],
  ["/app/time/timesheets", "Timesheets", true],
  ["/app/time/payroll", "Payroll", true],
  ["/app/time/settings", "Pay and settings", true],
] as const;

export default function TimeTabs({ on, manage }: { on: string; manage: boolean }) {
  return (
    <div className="tabs" style={{ width: "fit-content", maxWidth: "100%", overflowX: "auto" }}>
      {TABS.filter(([, , m]) => manage || !m).map(([href, label]) => (
        <Link key={href} href={href} className={on === href ? "on" : ""} style={{ whiteSpace: "nowrap" }}>{label}</Link>
      ))}
    </div>
  );
}
