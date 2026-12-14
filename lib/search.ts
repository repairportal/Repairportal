import type { Prisma } from "@prisma/client";
import { digits } from "./format";

export function ticketSearch(storeId: string, q: string): Prisma.TicketWhereInput {
  const where: Prisma.TicketWhereInput = { storeId };
  q = q.trim();
  if (!q) return where;
  const n = parseInt(q.replace(/^#/, ""), 10);
  const d = digits(q);
  where.OR = [
    ...(String(n) === q.replace(/^#/, "") ? [{ number: n }] : []),
    { customer: { name: { contains: q, mode: "insensitive" } } },
    ...(d.length >= 3 ? [{ customer: { phoneDigits: { contains: d } } }] : []),
    { device: { model: { contains: q, mode: "insensitive" } } },
    { device: { brand: { contains: q, mode: "insensitive" } } },
    { device: { serial: { contains: q, mode: "insensitive" } } },
    { issue: { contains: q, mode: "insensitive" } },
  ];
  return where;
}

