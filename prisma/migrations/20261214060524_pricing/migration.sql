-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "autoPrice" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "costUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "supplierSku" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "laborCents" INTEGER NOT NULL DEFAULT 9999,
ADD COLUMN     "maxDiscountCents" INTEGER NOT NULL DEFAULT 1000,
ADD COLUMN     "partMarkupBps" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "InventoryItem_storeId_supplier_supplierSku_idx" ON "InventoryItem"("storeId", "supplier", "supplierSku");
