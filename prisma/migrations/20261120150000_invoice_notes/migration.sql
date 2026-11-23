-- Credit / debit notes reference the customer invoice they adjust, and credit
-- notes record how much of themselves was applied to that invoice's balance.

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN "originalInvoiceId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "creditApplied" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Invoice_originalInvoiceId_idx" ON "Invoice"("originalInvoiceId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_originalInvoiceId_fkey" FOREIGN KEY ("originalInvoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
