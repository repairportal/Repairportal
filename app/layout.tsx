import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Repairportal: repair shop software", template: "%s · Repairportal" },
  description: "Cloud repair shop software: check-in, tickets, POS, inventory, texting, AI receptionist and reviews in one place.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
