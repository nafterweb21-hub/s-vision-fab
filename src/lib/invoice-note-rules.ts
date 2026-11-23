// Pure, client-safe rules for credit and debit notes. Notes are Invoice rows
// whose invoiceType is "Credit Note" / "Debit Note"; each one adjusts a single
// customer invoice (originalInvoiceId).
//
//  - A credit note, once submitted, is applied to its original invoice: up to the
//    invoice's balance due comes off that balance (Invoice.creditApplied on both
//    rows). Whatever is left over (the invoice was already paid) stays in the credit
//    note's own balanceDue as credit owed to the customer. Void / revise releases it.
//  - A debit note only references its original invoice; it is a separate amount the
//    customer owes and is paid through receipts like an invoice.
//
// Server side: src/lib/invoice-notes.ts. Forms and lists: src/app/dashboard/sales/note.

export type NoteKind = "credit" | "debit";
export type NoteType = "Credit Note" | "Debit Note";

export const NOTE_TYPE: Record<NoteKind, NoteType> = {
  credit: "Credit Note",
  debit: "Debit Note",
};

/** The note type for a kind sent by a client, or an error for anything else. */
export function noteTypeOf(kind: unknown): NoteType {
  if (kind === "credit" || kind === "debit") return NOTE_TYPE[kind];
  throw new Error("Unknown note type.");
}

/** Statuses of a customer invoice that notes may be raised against and submitted on. */
export const NOTE_SOURCE_INVOICE_STATUSES = ["Submitted", "Partially Paid", "Fully Paid"] as const;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type SourceInvoiceLike = {
  invoiceNo?: string | null;
  invoiceType?: string | null;
  status?: string | null;
  customerId?: string | null;
  currencyId?: string | null;
  amountAfterTax?: unknown;
  creditApplied?: unknown;
  balanceDue?: unknown;
};

/**
 * Why `inv` cannot be the original invoice of a note for this customer and
 * currency, or null when it can.
 */
export function noteSourceBlockReason(
  inv: SourceInvoiceLike | null | undefined,
  note: { customerId?: string | null; currencyId?: string | null },
  noteLabel = "note",
): string | null {
  if (!inv) return `Pick the original invoice this ${noteLabel} adjusts.`;
  const no = inv.invoiceNo || "The selected invoice";
  if (inv.invoiceType !== "Customer Invoice") return `${no} is not a customer invoice.`;
  if (!(NOTE_SOURCE_INVOICE_STATUSES as readonly string[]).includes(inv.status || "")) {
    return `Invoice ${no} is ${inv.status || "not submitted"}; a ${noteLabel} can only be raised against a submitted invoice.`;
  }
  if (note.customerId && inv.customerId !== note.customerId) {
    return `Invoice ${no} belongs to a different customer.`;
  }
  if (note.currencyId && inv.currencyId !== note.currencyId) {
    return `The ${noteLabel} currency must match the currency of invoice ${no}.`;
  }
  return null;
}

/** How much of the invoice's value has not been credited yet. */
export function creditRoom(inv: SourceInvoiceLike): number {
  return round2(Math.max(0, (Number(inv.amountAfterTax) || 0) - (Number(inv.creditApplied) || 0)));
}

/** Error when a credit note of `noteTotal` would credit more than the invoice is worth. */
export function creditNoteLimitError(noteTotal: unknown, inv: SourceInvoiceLike): string | null {
  const total = Number(noteTotal) || 0;
  const room = creditRoom(inv);
  if (total > room + 0.005) {
    return `This credit note (${total.toFixed(2)}) is more than is left to credit on invoice ${inv.invoiceNo || ""} (${room.toFixed(2)}).`;
  }
  return null;
}

/** Part of a credit note that comes off the invoice balance; the rest is credit owed to the customer. */
export function creditToApply(noteTotal: unknown, invoiceBalanceDue: unknown): number {
  return round2(Math.max(0, Math.min(Number(noteTotal) || 0, Number(invoiceBalanceDue) || 0)));
}
