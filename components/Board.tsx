"use client";
import Link from "next/link";
import { useOptimistic, useState, startTransition } from "react";
import { setStatus } from "@/app/actions/shop";
import { STATUSES } from "@/lib/tickets";

type Row = { id: string; number: number; status: string; rush: boolean; dueAt: string | null; customer: string; device: string; problem: string; tech: string; total: number; bal: number };

export default function Board({ rows, showDone, currency }: { rows: Row[]; showDone: boolean; currency: string }) {
  const [items, move] = useOptimistic(rows, (s, { id, status }: { id: string; status: string }) => s.map((r) => (r.id === id ? { ...r, status } : r)));
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const fmt = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(c / 100);
  const now = Date.now();
  const drop = (status: string) => {
    if (!drag) return;
    const id = drag;
    setDrag(null); setOver(null);
    startTransition(async () => { move({ id, status }); await setStatus(id, status); });
  };
  return (
    <>
      <div className="board">
        {STATUSES.filter((s) => showDone || s.key !== "DONE").map((s) => {
          const col = items.filter((r) => r.status === s.key).sort((a, b) => Number(b.rush) - Number(a.rush) || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));
          return (
            <div key={s.key} className={"col" + (over === s.key ? " over" : "")} onDragOver={(e) => { if (drag) { e.preventDefault(); setOver(s.key); } }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); drop(s.key); }}>
              <h3 style={{ ["--c" as string]: s.color }}>{s.label}<b>{col.length}</b></h3>
              {col.map((r) => {
                const late = r.dueAt && new Date(r.dueAt).getTime() < now && r.status !== "READY" && r.status !== "DONE";
                return (
                  <Link key={r.id} href={`/app/tickets/${r.number}`} className="tc" draggable onDragStart={() => setDrag(r.id)} onDragEnd={() => { setDrag(null); setOver(null); }}>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="no">#{r.number}</span>{r.rush && <span className="rush">RUSH</span>}<span className="sp" />
                      {r.dueAt && r.status !== "DONE" && <span className={"due" + (late ? " late" : "")}>{late ? "Overdue · " : "Due "}{new Date(r.dueAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
                    </div>
                    <p className="nm">{r.customer}</p>
                    <div className="small">{r.device}</div>
                    <div className="is">{r.problem}</div>
                    <div className="row small" style={{ marginTop: 6 }}><span className="mut">{r.tech}</span><span className="sp" />{r.total > 0 && <span>{fmt(r.total)}{r.bal > 0 && r.bal < r.total ? <span className="mut"> · {fmt(r.bal)} due</span> : null}</span>}</div>
                  </Link>
                );
              })}
              {!col.length && <p className="empty">Drop tickets here</p>}
            </div>
          );
        })}
      </div>
      <p className="small mut">Drag a card to change its status, or open it to change status there.</p>
    </>
  );
}
