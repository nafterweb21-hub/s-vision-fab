-- Purchase Order payment term becomes free text instead of a PaymentTermProfile link.

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN "paymentTerm" TEXT;

-- Keep any value already picked from the profile list
UPDATE "PurchaseOrder" po
SET "paymentTerm" = ptp."name"
FROM "PaymentTermProfile" ptp
WHERE po."paymentTermId" = ptp."id";

-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_paymentTermId_fkey";

-- AlterTable
ALTER TABLE "PurchaseOrder" DROP COLUMN "paymentTermId";
