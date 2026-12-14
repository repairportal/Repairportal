import { statusOf } from "@/lib/tickets";
export default function Badge({ status }: { status: string }) {
  const s = statusOf(status);
  return <span className="badge" style={{ ["--c" as string]: s.color }}>{s.label}</span>;
}
export function Due({ dueAt, status }: { dueAt: Date | null; status: string }) {
  if (!dueAt || status === "DONE") return null;
  const late = dueAt < new Date() && status !== "READY";
  return <span className={"due" + (late ? " late" : "")}>{late ? "Overdue · " : "Due "}{dueAt.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>;
}
