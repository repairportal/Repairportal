import Link from "next/link";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import { SettingsForm, StaffForm } from "@/components/SettingsForms";
import { removeStaff } from "@/app/actions/shop";

export const metadata = { title: "Settings" };
const ROLE: Record<string, string> = { OWNER: "Owner", MANAGER: "Manager", TECH: "Technician", FRONT_DESK: "Front desk" };

export default async function Settings() {
  const { store, role, membershipId } = await requireStore();
  const members = await prisma.membership.findMany({ where: { storeId: store.id }, include: { user: true }, orderBy: { createdAt: "asc" } });
  const manage = canManage(role);
  return (
    <div className="grid" style={{ maxWidth: 860 }}>
      <div className="row"><h1>Settings</h1><span className="sp" /><Link className="btn" href="/app/settings/billing">Plan and billing</Link></div>
      <SettingsForm store={store} disabled={!manage} />
      <div className="card">
        <h2>Team</h2>
        <table><tbody>{members.map((mm) => <tr key={mm.id}><td><b>{mm.user.name}</b><div className="small mut">{mm.user.email}</div></td><td>{ROLE[mm.role]}</td>
          <td style={{ width: 100 }}>{manage && mm.role !== "OWNER" && mm.id !== membershipId && <form action={removeStaff}><input type="hidden" name="id" value={mm.id} /><button className="sm ghost danger">Remove</button></form>}</td></tr>)}</tbody></table>
        {manage && <StaffForm />}
      </div>
    </div>
  );
}
