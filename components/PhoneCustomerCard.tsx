import Link from "next/link";
import { prisma } from "@/lib/db";
import { e164 } from "@/lib/phone";
import PhoneBubbles from "./PhoneBubbles";
import PhoneTextForm from "./PhoneTextForm";

/** Texts with this customer, on their customer page. Hidden until the shop connects a number. */
export default async function PhoneCustomerCard({ storeId, customer }: { storeId: string; customer: { id: string; phone: string } }) {
  const line = await prisma.phoneLine.findUnique({ where: { storeId }, select: { id: true } });
  if (!line) return null;
  const num = e164(customer.phone);
  const msgs = (
    await prisma.phoneMessage.findMany({
      where: { storeId, OR: [{ customerId: customer.id }, ...(num.length >= 11 ? [{ counterpart: num }] : [])] },
      orderBy: { createdAt: "desc" },
      take: 20,
    })
  ).reverse();
  const calls = await prisma.phoneCall.count({ where: { storeId, OR: [{ customerId: customer.id }, ...(num.length >= 11 ? [{ counterpart: num }] : [])] } });
  return (
    <div className="card">
      <div className="row"><h3>Texts</h3><span className="sp" />{calls > 0 && <Link className="small" href="/app/phone?tab=calls">{calls} call{calls === 1 ? "" : "s"}</Link>}{num.length >= 11 && <Link className="small" href={`/app/phone?c=${encodeURIComponent(num)}`}>Open in inbox</Link>}</div>
      {num.length >= 11 ? <><PhoneBubbles msgs={msgs} /><PhoneTextForm to={num} customerId={customer.id} /></> : <p className="empty">Add a phone number to text this customer.</p>}
    </div>
  );
}
