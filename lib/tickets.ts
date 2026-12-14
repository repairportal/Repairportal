import type { TicketStatus } from "@prisma/client";

export const STATUSES: { key: TicketStatus; label: string; color: string }[] = [
  { key: "NEW", label: "New", color: "#4f7fe0" },
  { key: "DIAGNOSING", label: "Diagnosing", color: "#8a63d2" },
  { key: "WAITING_APPROVAL", label: "Waiting approval", color: "#d9960f" },
  { key: "WAITING_PARTS", label: "Waiting parts", color: "#d4702a" },
  { key: "IN_REPAIR", label: "In repair", color: "#ff2e7e" },
  { key: "READY", label: "Ready for pickup", color: "#14a173" },
  { key: "DONE", label: "Done", color: "#6b7f88" },
];
export const statusOf = (k: string) => STATUSES.find((s) => s.key === k) ?? STATUSES[0];

export const PROBLEMS = ["Cracked screen", "Battery", "Charging port", "Water damage", "No power", "Back glass", "Camera", "Speaker / mic", "Buttons", "Software / slow", "Data recovery", "Diagnostic"];
export const CONDITION = ["Powers on", "Screen cracked", "Back cracked", "Dents / scratches", "Buttons work", "Cameras work", "Face / Touch ID works", "Signs of liquid", "SIM tray present"];
export const DEVICE_TYPES = ["Phone", "Tablet", "Laptop", "Desktop", "Console", "Watch", "Other"];
export const METHODS = ["Cash", "Card", "Transfer", "Other"];

type Line = { qty: number; unitPrice: number; taxable: boolean };
/** Tax is computed per line from its `taxable` flag. Parts are taxable; labor follows the store's taxLabor setting. */
export function totals(lines: Line[], payments: { amount: number }[], taxBps: number) {
  const sub = lines.reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const taxBase = lines.filter((l) => l.taxable).reduce((a, l) => a + l.qty * l.unitPrice, 0);
  const tax = Math.round((taxBase * taxBps) / 10000);
  const total = sub + tax;
  const paid = payments.reduce((a, p) => a + p.amount, 0);
  return { sub, taxBase, tax, total, paid, bal: total - paid };
}

export const isLate = (t: { dueAt: Date | null; status: TicketStatus }) =>
  !!t.dueAt && t.dueAt < new Date() && t.status !== "READY" && t.status !== "DONE";
