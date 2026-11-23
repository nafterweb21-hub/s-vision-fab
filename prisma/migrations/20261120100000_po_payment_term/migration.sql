-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN "paymentTermId" TEXT;

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_paymentTermId_fkey" FOREIGN KEY ("paymentTermId") REFERENCES "PaymentTermProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
