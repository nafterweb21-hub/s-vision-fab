// Credit / debit note status rules and wording shared by the note list and form.
// Notes are Invoice rows (see src/lib/invoice-note-rules.ts), so they share the
// invoice lifecycle: Draft → Submitted → (Old Version on revise) | Void.
// Receipts can rewrite a debit note's status to "Partially Paid" / "Fully Paid";
// those are payment states of a Submitted note, so read-only checks fold them in.
import type { Tone } from "@/components/form-ui";
import { NOTE_TYPE, type NoteKind, type NoteType } from "@/lib/invoice-note-rules";

export type { NoteKind };

export type NoteConfig = {
  kind: NoteKind;
  type: NoteType;
  /** "credit note" — for sentences. */
  noun: string;
  /** "Credit Note" — for titles. */
  title: string;
  /** "Credit Notes". */
  plural: string;
  path: string;
};

export const NOTE_CONFIG: Record<NoteKind, NoteConfig> = {
  credit: {
    kind: "credit",
    type: NOTE_TYPE.credit,
    noun: "credit note",
    title: "Credit Note",
    plural: "Credit Notes",
    path: "/dashboard/sales/credit-note",
  },
  debit: {
    kind: "debit",
    type: NOTE_TYPE.debit,
    noun: "debit note",
    title: "Debit Note",
    plural: "Debit Notes",
    path: "/dashboard/sales/debit-note",
  },
};

export const NOTE_STATUSES = ["Draft", "Submitted", "Old Version", "Void"] as const;
export type NoteStatus = (typeof NOTE_STATUSES)[number];

export type NotePaymentState = "Partial" | "Paid";

const PAID_ALIASES = new Set(["Fully Paid", "Paid"]);
const PARTIAL_ALIASES = new Set(["Partially Paid", "Partial"]);

/** Lifecycle status, tolerant of the receipt-driven payment statuses and the legacy "Old Revise" spelling. */
export function normalizeNoteStatus(status: string | null | undefined): string {
  if (!status) return "Draft";
  if (status === "Old Revise") return "Old Version";
  if (PAID_ALIASES.has(status) || PARTIAL_ALIASES.has(status)) return "Submitted";
  return status;
}

/** Payment side, only when a receipt has rewritten the status (null otherwise). */
export function notePaymentState(status: string | null | undefined): NotePaymentState | null {
  if (status && PAID_ALIASES.has(status)) return "Paid";
  if (status && PARTIAL_ALIASES.has(status)) return "Partial";
  return null;
}

export const NOTE_STATUS_TONE: Record<NoteStatus, Tone> = {
  Draft: "amber",
  Submitted: "emerald",
  "Old Version": "slate",
  Void: "rose",
};

export function noteStatusTone(status: string | null | undefined): Tone {
  return NOTE_STATUS_TONE[normalizeNoteStatus(status) as NoteStatus] ?? "blue";
}

export const NOTE_PAYMENT_TONE: Record<NotePaymentState, Tone> = {
  Partial: "sky",
  Paid: "emerald",
};

/** Draft and submitted (including paid) notes can be printed. */
export function isNotePrintable(status: string | null | undefined): boolean {
  const s = normalizeNoteStatus(status);
  return s === "Draft" || s === "Submitted";
}

export function einvoiceTone(status: string | null | undefined): Tone {
  if (status === "Generated") return "emerald";
  if (status === "Failed") return "rose";
  if (status === "Cancelled") return "slate";
  return "blue";
}
