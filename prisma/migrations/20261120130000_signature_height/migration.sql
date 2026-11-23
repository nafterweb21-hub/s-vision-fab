-- Printed height (px) of the digital signature image on printouts.

-- AlterTable
ALTER TABLE "GeneralSetting" ADD COLUMN "signatureHeight" INTEGER NOT NULL DEFAULT 40;
