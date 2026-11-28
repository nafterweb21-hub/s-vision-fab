-- AlterTable
ALTER TABLE "PaymentTermProfile" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "BankProfile" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;
