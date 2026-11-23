import { prisma } from "@/lib/prisma";

/**
 * Printout settings (signature, background, footer, director name) are owned
 * per team so each team can manage its own documents without Admin access.
 *
 *   operations → Delivery Order, Certificate of Conformity
 *   purchase   → Purchase Order, PO Subcon, Job Work Inward / Return
 *   finance    → Invoice, Receipt
 */
export const PRINT_SCOPES = ["operations", "purchase", "finance"] as const;
export type PrintScope = (typeof PRINT_SCOPES)[number];

/** Permission module that guards each scope's settings page. */
export const PRINT_SCOPE_MODULE: Record<PrintScope, string> = {
  operations: "OPERATIONS_SETTINGS",
  purchase: "PURCHASE_SETTINGS",
  finance: "FINANCE_SETTINGS",
};

export const SIGNATURE_MIN = 20;
export const SIGNATURE_MAX = 120;

export function clampSignatureHeight(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 40;
  return Math.min(SIGNATURE_MAX, Math.max(SIGNATURE_MIN, n));
}

export interface PrintSettingInput {
  enableSignature: boolean;
  signatureUrl: string;
  signatureHeight: number;
  enableInvoiceBackground: boolean;
  invoiceBackgroundUrl: string;
  enableInvoiceFooter: boolean;
  invoiceFooterUrl: string;
  enableDirectorName: boolean;
  directorName: string;
}

/**
 * The scope's settings row, created on first use from the legacy shared
 * `GeneralSetting` row so an environment synced with `db push` (which skips the
 * migration's seed step) still prints exactly as before.
 */
export async function getPrintSetting(scope: PrintScope) {
  const existing = await prisma.printSetting.findUnique({ where: { scope } });
  if (existing) return existing;

  const legacy = await prisma.generalSetting.findFirst({ orderBy: { createdAt: "asc" } });
  return prisma.printSetting.upsert({
    where: { scope },
    update: {},
    create: {
      scope,
      enableSignature: legacy?.enableSignature ?? false,
      signatureUrl: legacy?.signatureUrl ?? null,
      signatureHeight: legacy?.signatureHeight ?? 40,
      enableInvoiceBackground: legacy?.enableInvoiceBackground ?? false,
      invoiceBackgroundUrl: legacy?.invoiceBackgroundUrl ?? null,
      enableInvoiceFooter: legacy?.enableInvoiceFooter ?? false,
      invoiceFooterUrl: legacy?.invoiceFooterUrl ?? null,
      enableDirectorName: legacy?.enableDirectorName ?? false,
      directorName: legacy?.directorName ?? null,
    },
  });
}

export async function savePrintSetting(scope: PrintScope, data: PrintSettingInput) {
  const fields = {
    enableSignature: Boolean(data.enableSignature),
    signatureUrl: data.signatureUrl || null,
    signatureHeight: clampSignatureHeight(data.signatureHeight),
    enableInvoiceBackground: Boolean(data.enableInvoiceBackground),
    invoiceBackgroundUrl: data.invoiceBackgroundUrl || null,
    enableInvoiceFooter: Boolean(data.enableInvoiceFooter),
    invoiceFooterUrl: data.invoiceFooterUrl || null,
    enableDirectorName: Boolean(data.enableDirectorName),
    directorName: (data.directorName || "").trim() || null,
  };
  // Make sure the row exists (seeded from legacy) before applying the update.
  await getPrintSetting(scope);
  return prisma.printSetting.update({ where: { scope }, data: fields });
}
