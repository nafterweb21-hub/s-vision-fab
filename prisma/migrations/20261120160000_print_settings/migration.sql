-- Per-team printout settings, split out of the single GeneralSetting row.

-- CreateTable
CREATE TABLE "PrintSetting" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "enableSignature" BOOLEAN NOT NULL DEFAULT false,
    "signatureUrl" TEXT,
    "signatureHeight" INTEGER NOT NULL DEFAULT 40,
    "invoiceBackgroundUrl" TEXT,
    "enableInvoiceBackground" BOOLEAN NOT NULL DEFAULT false,
    "invoiceFooterUrl" TEXT,
    "enableInvoiceFooter" BOOLEAN NOT NULL DEFAULT false,
    "enableDirectorName" BOOLEAN NOT NULL DEFAULT false,
    "directorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrintSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrintSetting_scope_key" ON "PrintSetting"("scope");

-- Seed every scope from the existing shared settings so printouts are unchanged.
INSERT INTO "PrintSetting" (
    "id", "scope", "enableSignature", "signatureUrl", "signatureHeight",
    "invoiceBackgroundUrl", "enableInvoiceBackground", "invoiceFooterUrl",
    "enableInvoiceFooter", "enableDirectorName", "directorName", "updatedAt"
)
SELECT
    'ps_' || s.scope, s.scope, g."enableSignature", g."signatureUrl", g."signatureHeight",
    g."invoiceBackgroundUrl", g."enableInvoiceBackground", g."invoiceFooterUrl",
    g."enableInvoiceFooter", g."enableDirectorName", g."directorName", CURRENT_TIMESTAMP
FROM (SELECT * FROM "GeneralSetting" ORDER BY "createdAt" LIMIT 1) g
CROSS JOIN (VALUES ('operations'), ('purchase'), ('finance')) AS s(scope)
ON CONFLICT ("scope") DO NOTHING;
