-- AlterTable
ALTER TABLE "StockItem" ADD COLUMN "openingPieces" DECIMAL(65,30) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "MaterialConsumptionItem" ADD COLUMN "pieceQty" DECIMAL(65,30) NOT NULL DEFAULT 0;
