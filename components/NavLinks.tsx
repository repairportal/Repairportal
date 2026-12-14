"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/app", "Home", "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"],
  ["/app/check-in", "Check in", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8"],
  ["/app/register", "Register", "M3 7h18v13H3zM7 7V4h10v3M7 12h4M7 16h10"],
  ["/app/tickets", "Tickets", "M4 5h16v4a3 3 0 0 0 0 6v4H4v-4a3 3 0 0 0 0-6z"],
  ["/app/customers", "Customers", "M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-6"],
  ["/app/phone", "Phone", "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"],
  ["/app/reviews", "Reviews", "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"],
  ["/app/inventory", "Inventory", "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8"],
  ["/app/sales", "Invoices", "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4"],
  ["/app/time", "Time clock", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"],
  ["/app/finance", "Finance", "M3 6h18v12H3zM3 10h18M7 15h3"],
  ["/app/reports", "Reports", "M4 20V10M10 20V4M16 20v-7M22 20H2"],
  ["/app/settings", "Settings", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4"],
];

export default function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map(([href, label, d]) => {
        const on = href === "/app" ? path === "/app" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={"l" + (on ? " on" : "")}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={d} /></svg>
            {label}
          </Link>
        );
      })}
    </>
  );
}
