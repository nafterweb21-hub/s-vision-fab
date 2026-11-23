-- Outsource flag on Main Process: drives which WO processes the subcon PO offers.
ALTER TABLE "MainProcess" ADD COLUMN "outsource" BOOLEAN NOT NULL DEFAULT false;
-- Keep current behaviour: the subcon PO used to match main processes named "Outsourc...".
UPDATE "MainProcess" SET "outsource" = true WHERE "process" ILIKE '%outsourc%';
