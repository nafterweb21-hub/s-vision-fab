"use server";
/* eslint-disable @typescript-eslint/no-explicit-any */
// Server actions behind the Credit Note and Debit Note screens. Both are Invoice
// rows; `kind` picks which, and every action checks the row really is that kind.
// Logic lives in src/lib/invoice-notes.ts.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { RecordStatus } from "@/lib/status";
import { noteTypeOf, type NoteKind } from "@/lib/invoice-note-rules";
import {
  cancelNoteEInvoice as cancelNoteEInvoiceLib,
  createNote as createNoteLib,
  generateNoteEInvoice as generateNoteEInvoiceLib,
  getNote as getNoteLib,
  listNotes,
  listNoteSourceInvoices,
  reviseNote as reviseNoteLib,
  submitNote as submitNoteLib,
  updateNote as updateNoteLib,
  voidNote as voidNoteLib,
} from "@/lib/invoice-notes";

type Result<T = any> = { success: true; data?: T; status?: string } | { success: false; error: string };

const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

function friendly(error: any): string {
  const msg = error?.message || String(error);
  if (msg.includes("Foreign key constraint")) {
    return "A related record (customer, contact person, part…) could not be found. Please check your selections.";
  }
  return msg;
}

/** Revalidates the note list and every invoice screen whose balance a note can move. */
function refresh(kind: NoteKind) {
  revalidatePath(kind === "credit" ? "/dashboard/sales/credit-note" : "/dashboard/sales/debit-note");
  revalidatePath("/dashboard/sales/invoice");
  revalidatePath("/dashboard/sales/receipt");
}

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { success: true, data: json(await fn()) };
  } catch (error: any) {
    return { success: false, error: friendly(error) };
  }
}

export async function getNotes(kind: NoteKind) {
  return run(() => listNotes(noteTypeOf(kind)));
}

export async function getNote(kind: NoteKind, id: string) {
  return run(() => getNoteLib(noteTypeOf(kind), id));
}

export async function getNoteFormData() {
  return run(async () => {
    const [companies, customers, paymentTerms, currencies, taxes, employees, uoms, parts, banks] = await Promise.all([
      prisma.companyProfile.findMany({ where: { status: "Active" } }),
      prisma.customerProfile.findMany({ where: { status: "Active" }, include: { addresses: true, contactPersons: true } }),
      prisma.paymentTermProfile.findMany({ where: { status: "Active" } }),
      prisma.currency.findMany({ where: { status: "Active" } }),
      prisma.taxProfile.findMany({ where: { status: "Active" } }),
      prisma.employee.findMany({ where: { status: RecordStatus.Active }, include: { user: true } }),
      prisma.uomProfile.findMany({ where: { status: "Active" } }),
      prisma.finishedGoodProfile.findMany({ where: { status: "Active" } }),
      prisma.bankProfile.findMany({ where: { status: "Active" } }),
    ]);
    return { companies, customers, paymentTerms, currencies, taxes, employees, uoms, parts, banks };
  });
}

/** Submitted customer invoices a note can be raised against (all customers when none given). */
export async function getNoteSourceInvoices(customerId?: string | null, includeId?: string | null) {
  return run(() => listNoteSourceInvoices(customerId, includeId));
}

export async function createNote(kind: NoteKind, data: any) {
  const res = await run(() => createNoteLib(noteTypeOf(kind), data));
  if (res.success) refresh(kind);
  return res;
}

export async function updateNote(kind: NoteKind, id: string, data: any) {
  const res = await run(() => updateNoteLib(noteTypeOf(kind), id, data));
  if (res.success) refresh(kind);
  return res;
}

export async function submitNote(kind: NoteKind, id: string): Promise<Result> {
  try {
    const { status, applied } = await submitNoteLib(noteTypeOf(kind), id);
    refresh(kind);
    return { success: true, status, data: { applied } };
  } catch (error: any) {
    return { success: false, error: friendly(error) };
  }
}

export async function voidNote(kind: NoteKind, id: string) {
  const res = await run(() => voidNoteLib(noteTypeOf(kind), id));
  if (res.success) refresh(kind);
  return res;
}

export async function reviseNote(kind: NoteKind, id: string, data: any) {
  const res = await run(() => reviseNoteLib(noteTypeOf(kind), id, data));
  if (res.success) refresh(kind);
  return res;
}

export async function generateNoteEInvoice(kind: NoteKind, id: string) {
  const res = await run(() => generateNoteEInvoiceLib(noteTypeOf(kind), id));
  refresh(kind); // a failure is recorded on the row too
  return res;
}

export async function cancelNoteEInvoice(kind: NoteKind, id: string, reasonCode: string, remark: string) {
  const res = await run(() => cancelNoteEInvoiceLib(noteTypeOf(kind), id, reasonCode, remark));
  if (res.success) refresh(kind);
  return res;
}
