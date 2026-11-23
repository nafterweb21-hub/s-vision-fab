-- Quotation "Prepared By" (a director), separate from "Our Contact".

-- AlterTable
ALTER TABLE "Quotation" ADD COLUMN "preparedById" TEXT;

-- AddForeignKey
ALTER TABLE "Quotation" ADD CONSTRAINT "Quotation_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
