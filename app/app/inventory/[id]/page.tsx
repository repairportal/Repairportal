import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { canManage, requireStore } from "@/lib/auth";
import ItemForm from "@/components/ItemForm";
import { deleteItem } from "@/app/actions/shop";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { store, role } = await requireStore();
  const { id } = await params;
  const item = id === "new" ? null : await prisma.inventoryItem.findFirst({ where: { id, storeId: store.id } });
  if (id !== "new" && !item) notFound();
  return (
    <div style={{ maxWidth: 760 }} className="grid">
      <h1>{item ? "Edit item" : "Add part or product"}</h1>
      <ItemForm item={item ?? undefined} />
      {item && canManage(role) && <form action={deleteItem} className="row"><input type="hidden" name="id" value={item.id} /><span className="sp" /><button className="sm ghost danger">Delete item</button></form>}
    </div>
  );
}
