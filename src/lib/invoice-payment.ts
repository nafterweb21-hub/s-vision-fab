// Payment-side status of a submitted invoice, driven by receipts and applied
// credit notes. Pure and client-safe: used by src/lib/receipts.ts (confirm /
// void a receipt), src/lib/invoice-notes.ts (apply / release a credit note) and
// the invoice server actions (submit, revise), so all of them agree.
//
// Balance rule everywhere: balanceDue = amountAfterTax - amountPaid - creditApplied.

export type InvoicePaymentStatus = "Submitted" | "Partially Paid" | "Fully Paid";

/**
 * Status a submitted invoice should carry for what has been settled so far
 * (receipts + applied credit notes) and the balance left: nothing settled ->
 * "Submitted", balance cleared -> "Fully Paid", else "Partially Paid".
 */
export function invoicePaymentStatus(
  amountPaid: unknown,
  balanceDue: unknown,
  creditApplied: unknown = 0,
): InvoicePaymentStatus {
  const settled = (Number(amountPaid) || 0) + (Number(creditApplied) || 0);
  const balance = Number(balanceDue) || 0;
  if (settled <= 0) return "Submitted";
  if (balance <= 0) return "Fully Paid";
  return "Partially Paid";
}

/**
 * Balance due once an invoice's total is (re)computed while keeping what was
 * already received and credited. Returns an error message instead when the new
 * total would fall below that. `docLabel` is the noun used in the message
 * ("invoice", "credit note", "debit note").
 */
export function balanceDueAfterRecalc(
  total: number,
  amountPaid: unknown,
  docLabel = "invoice",
  creditApplied: unknown = 0,
): { ok: true; balanceDue: number } | { ok: false; error: string } {
  const paid = Number(amountPaid) || 0;
  const credit = Number(creditApplied) || 0;
  const t = Number(total) || 0;
  if (paid + credit > 0 && t + 0.005 < paid + credit) {
    const what =
      paid > 0 && credit > 0
        ? `the amount already received (${paid.toFixed(2)}) plus credit notes applied (${credit.toFixed(2)})`
        : paid > 0
          ? `the amount already received (${paid.toFixed(2)})`
          : `the credit notes applied to it (${credit.toFixed(2)})`;
    const fix = credit > 0 ? "Void or revise those receipts / credit notes first." : "Void or reverse its receipts first.";
    return { ok: false, error: `The new ${docLabel} total (${t.toFixed(2)}) is less than ${what}. ${fix}` };
  }
  return { ok: true, balanceDue: Math.round((t - paid - credit + Number.EPSILON) * 100) / 100 };
}
