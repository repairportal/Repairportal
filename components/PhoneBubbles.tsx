import { fmtDateTime } from "@/lib/format";

/** Chat-style list of texts, shared with the customer page. */
export default function PhoneBubbles({ msgs }: { msgs: { id: string; direction: string; body: string; createdAt: Date; author: string; ai: boolean; status: string }[] }) {
  if (!msgs.length) return <p className="empty">No texts yet.</p>;
  return (
    <div className="grid" style={{ gap: 8, margin: "12px 0", maxHeight: 520, overflowY: "auto" }}>
      {msgs.map((m) => {
        const out = m.direction === "out";
        return (
          <div key={m.id} style={{ justifySelf: out ? "end" : "start", maxWidth: "78%" }}>
            <div style={{ whiteSpace: "pre-wrap", padding: "8px 12px", borderRadius: 14, background: out ? "var(--acc)" : "var(--card2)", color: out ? "#fff" : undefined }}>{m.body}</div>
            <div className="small mut" style={{ textAlign: out ? "right" : "left" }}>
              {out && (m.ai ? "AI · " : m.author ? `${m.author} · ` : "")}{fmtDateTime(m.createdAt)}{out && m.status === "failed" ? " · not delivered" : out && m.status === "delivered" ? " · delivered" : ""}
            </div>
          </div>
        );
      })}
    </div>
  );
}

