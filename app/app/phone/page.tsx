import Link from "next/link";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { hasEncryptionKey } from "@/lib/crypto";
import { aiEnabled } from "@/lib/ai";
import { fmtDateTime } from "@/lib/format";
import { customerForNumber, e164, prettyPhone } from "@/lib/phone";
import PhoneSetupForm from "@/components/PhoneSetupForm";
import PhoneTextForm from "@/components/PhoneTextForm";
import PhoneBubbles from "@/components/PhoneBubbles";
import { disconnectPhone, markCallHandled } from "@/app/actions/phone";

export const metadata = { title: "Phone" };

const CALL: Record<string, [string, string]> = {
  ringing: ["Ringing", "var(--mut)"],
  answered: ["Answered", "var(--good)"],
  missed: ["Missed", "var(--bad)"],
  voicemail: ["Voicemail", "#d9960f"],
  ai: ["AI answered", "#8a63d2"],
};

export default async function PhonePage({ searchParams }: { searchParams: Promise<{ tab?: string; c?: string }> }) {
  const { store, role } = await requireStore();
  const sp = await searchParams;
  const line = await prisma.phoneLine.findUnique({ where: { storeId: store.id } });
  const tab = !line ? "setup" : sp.tab === "calls" || sp.tab === "setup" ? sp.tab : "texts";
  const unread = line ? await prisma.phoneMessage.count({ where: { storeId: store.id, direction: "in", readAt: null } }) : 0;
  const open = line ? await prisma.phoneCall.count({ where: { storeId: store.id, status: { in: ["missed", "voicemail", "ai"] }, handledAt: null } }) : 0;

  return (
    <div className="grid" style={{ maxWidth: 1100 }}>
      <div className="row">
        <h1>Phone</h1>
        {line && <span className="small mut">{prettyPhone(line.number)}</span>}
        <span className="sp" />
        {line && (
          <nav className="tabs">
            <Link href="/app/phone" className={tab === "texts" ? "on" : ""}>Texts{unread ? ` (${unread})` : ""}</Link>
            <Link href="/app/phone?tab=calls" className={tab === "calls" ? "on" : ""}>Calls{open ? ` (${open})` : ""}</Link>
            <Link href="/app/phone?tab=setup" className={tab === "setup" ? "on" : ""}>Setup</Link>
          </nav>
        )}
      </div>
      {tab === "setup" && <Setup storeId={store.id} manage={canManage(role)} />}
      {tab === "texts" && <Texts storeId={store.id} c={sp.c} />}
      {tab === "calls" && <Calls storeId={store.id} />}
    </div>
  );
}

async function Setup({ storeId, manage }: { storeId: string; manage: boolean }) {
  const line = await prisma.phoneLine.findUnique({ where: { storeId } });
  return (
    <>
      {!line && (
        <div className="card">
          <h3>Not connected yet</h3>
          <p>Link a phone number and your customers&apos; calls and texts come straight into Repairportal: texts land in this inbox next to the customer and their ticket, calls ring the phones you choose, and when nobody picks up the AI receptionist answers, gives repair status and quotes, and texts you the message.</p>
          <p className="small mut">You need a Twilio account (twilio.com) with a phone number. You can buy a new local number there, or move your current shop number over to it. Then paste the details below.</p>
        </div>
      )}
      {!hasEncryptionKey() && <p className="warn">Phone setup is switched off on this server until the encryption key is added (ENCRYPTION_KEY).</p>}
      {!manage && <p className="small mut">Only owners and managers can change phone settings.</p>}
      <PhoneSetupForm line={line} disabled={!manage || !hasEncryptionKey()} aiReady={aiEnabled()} />
      {line && manage && (
        <form action={disconnectPhone} className="row"><span className="sp" /><button className="sm ghost danger">Disconnect this number</button></form>
      )}
    </>
  );
}

async function Texts({ storeId, c }: { storeId: string; c?: string }) {
  // Latest message per conversation.
  const latest = await prisma.phoneMessage.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    distinct: ["counterpart"],
    take: 60,
  });
  const unreadBy = await prisma.phoneMessage.groupBy({ by: ["counterpart"], where: { storeId, direction: "in", readAt: null }, _count: true });
  const unread = new Map(unreadBy.map((u) => [u.counterpart, u._count]));
  const custIds = [...new Set(latest.map((m) => m.customerId).filter(Boolean))] as string[];
  const customers = new Map((await prisma.customer.findMany({ where: { storeId, id: { in: custIds } } })).map((x) => [x.id, x]));

  const sel = c ? e164(c) : latest[0]?.counterpart;
  const thread = sel ? await prisma.phoneMessage.findMany({ where: { storeId, counterpart: sel }, orderBy: { createdAt: "asc" }, take: 200 }) : [];
  if (sel) await prisma.phoneMessage.updateMany({ where: { storeId, counterpart: sel, direction: "in", readAt: null }, data: { readAt: new Date() } });
  const cust = thread.find((m) => m.customerId)?.customerId;
  const customer = cust
    ? customers.get(cust) ?? (await prisma.customer.findFirst({ where: { id: cust, storeId } }))
    : sel ? await customerForNumber(storeId, sel) : null;
  const tickets = customer
    ? await prisma.ticket.findMany({ where: { storeId, customerId: customer.id, status: { not: "DONE" } }, orderBy: { createdAt: "desc" }, take: 3, include: { device: true } })
    : [];

  if (!latest.length && !sel)
    return <div className="card"><p className="empty">No texts yet. When customers text your shop number they show up here. You can also text a customer from their ticket or customer page.</p></div>;

  return (
    <div className="grid" style={{ gridTemplateColumns: "minmax(220px, 300px) 1fr", alignItems: "start" }}>
      <div className="card" style={{ padding: 6 }}>
        {latest.map((m) => {
          const who = m.customerId ? customers.get(m.customerId)?.name : null;
          const n = unread.get(m.counterpart) ?? 0;
          return (
            <Link key={m.id} href={`/app/phone?c=${encodeURIComponent(m.counterpart)}`} className="rowlink" style={{ display: "block", padding: "8px 10px", borderRadius: 8, textDecoration: "none", background: m.counterpart === sel ? "var(--card2)" : undefined }}>
              <div className="row"><b>{who ?? prettyPhone(m.counterpart)}</b><span className="sp" />{n > 0 && <span className="badge" style={{ ["--c" as string]: "var(--acc)" }}>{n} new</span>}</div>
              <div className="small mut" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.direction === "out" ? "You: " : ""}{m.body}</div>
              <div className="small mut">{fmtDateTime(m.createdAt)}</div>
            </Link>
          );
        })}
      </div>
      {sel && (
        <div className="card">
          <div className="row">
            <h3>{customer ? <Link href={`/app/customers/${customer.id}`}>{customer.name}</Link> : prettyPhone(sel)}</h3>
            {customer && <span className="small mut">{prettyPhone(sel)}</span>}
            <span className="sp" />
            {tickets.map((t) => <Link key={t.id} className="btn sm" href={`/app/tickets/${t.number}`}>#{t.number} {t.device?.model ?? ""}</Link>)}
          </div>
          <PhoneBubbles msgs={thread} />
          <PhoneTextForm to={sel} customerId={customer?.id} ticketId={tickets[0]?.id} />
        </div>
      )}
    </div>
  );
}

async function Calls({ storeId }: { storeId: string }) {
  const calls = await prisma.phoneCall.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, take: 100 });
  const ids = [...new Set(calls.map((x) => x.customerId).filter(Boolean))] as string[];
  const customers = new Map((await prisma.customer.findMany({ where: { storeId, id: { in: ids } } })).map((x) => [x.id, x]));
  if (!calls.length) return <div className="card"><p className="empty">No calls yet.</p></div>;
  return (
    <div className="card">
      <table>
        <tbody>
          {calls.map((x) => {
            const [label, color] = CALL[x.status] ?? CALL.ringing;
            const who = x.customerId ? customers.get(x.customerId) : null;
            const needs = ["missed", "voicemail", "ai"].includes(x.status);
            return (
              <tr key={x.id} style={{ opacity: x.handledAt ? 0.6 : 1 }}>
                <td style={{ width: 170 }}>
                  {who ? <Link href={`/app/customers/${who.id}`}><b>{who.name}</b></Link> : <b>{prettyPhone(x.counterpart)}</b>}
                  {who && <div className="small mut">{prettyPhone(x.counterpart)}</div>}
                  <div className="small mut">{fmtDateTime(x.createdAt)}{x.durationSec ? ` · ${Math.ceil(x.durationSec / 60)} min` : ""}</div>
                </td>
                <td style={{ width: 110 }}><span style={{ color, fontWeight: 600 }}>{label}</span></td>
                <td>
                  {x.summary && <div>{x.summary}</div>}
                  {x.messageTaken && <div><span className="small mut">Message: </span>{x.messageTaken}</div>}
                  {Array.isArray(x.transcript) && (x.transcript as { who: string; text: string }[]).filter((t) => t.text).length > 1 && (
                    <details className="small" style={{ marginTop: 4 }}>
                      <summary>Conversation</summary>
                      {(x.transcript as { who: string; text: string }[]).filter((t) => t.text).map((t, i) => <div key={i}><b>{t.who === "ai" ? "AI" : "Caller"}:</b> {t.text}</div>)}
                    </details>
                  )}
                  {x.recordingUrl && <audio controls preload="none" src={`/app/phone/recording/${x.id}`} style={{ height: 32, marginTop: 4 }} />}
                </td>
                <td style={{ width: 200, textAlign: "right" }}>
                  <Link className="btn sm" href={`/app/phone?c=${encodeURIComponent(x.counterpart)}`}>Text back</Link>{" "}
                  {needs && (
                    <form action={markCallHandled} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={x.id} />
                      {x.handledAt ? <><input type="hidden" name="undo" value="1" /><button className="sm ghost">Done ✓</button></> : <button className="sm">Mark done</button>}
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
