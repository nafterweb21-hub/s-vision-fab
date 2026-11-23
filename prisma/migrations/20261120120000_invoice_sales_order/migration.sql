-- Invoice gets an optional Sales Order reference.

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "salesOrderId" TEXT;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "SalesOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
