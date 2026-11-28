/* eslint-disable @typescript-eslint/no-explicit-any */
// Credit and debit notes: Invoice rows with invoiceType "Credit Note" / "Debit Note"
// that adjust one customer invoice (originalInvoiceId). Rules live in
// src/lib/invoice-note-rules.ts; this module is the Prisma side, called by
// src/app/dashboard/sales/note/note.actions.ts.
//
// Locking: whenever a note's credit is applied to or released from its invoice,
// the invoice row is locked first and the note row second (SELECT ... FOR UPDATE),
// the same invoice-first order receipts and invoice revise use.
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma";
import { nextDocumentNo, requestedSequence } from "@/lib/document-numbering";
import { withRevision } from "@/lib/document-numbering.config";
import { computeGstBreakup, invoiceGstContext, invoiceGrandTotal, noteLineGstRate } from "@/lib/gst";
import type { GstBreakup } from "@/lib/gst";
import { balanceDueAfterRecalc, invoicePaymentStatus } from "@/lib/invoice-payment";
import {
  creditNoteLimitError,
  creditToApply,
  noteSourceBlockReason,
  NOTE_SOURCE_INVOICE_STATUSES,
  type NoteType,
} from "@/lib/invoice-note-rules";
import {
  invoiceDocLabel,
  invoiceReviseBlockReason,
  invoiceVoidBlockReason,
} from "@/app/dashboard/sales/invoice/inv-status";
import { collectEInvoiceIssues, prepareEInvoicePayload, generateIrn, cancelIrn, IrpError } from "@/lib/einvoice";

type Tx = Prisma.TransactionClient;
const D = Prisma.Decimal;

const DOC_CODE: Record<NoteType, "CREDIT_NOTE" | "DEBIT_NOTE"> = {
  "Credit Note": "CREDIT_NOTE",
  "Debit Note": "DEBIT_NOTE",
};

/** Statuses an invoice may be in while a credit note's credit sits on it. */
const CREDIT_HOLDING_STATUSES = ["Draft", ...NOTE_SOURCE_INVOICE_STATUSES] as string[];

const label = (type: NoteType) => invoiceDocLabel(type);
const Label = (type: NoteType) => (type === "Credit Note" ? "Credit note" : "Debit note");

async function lockInvoiceRow(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
}

/** The row must exist and be a note of this type, so one note screen can never act on another document. */
function assertNote<T extends { invoiceType: string } | null>(row: T, type: NoteType): asserts row is NonNullable<T> {
  if (!row || row.invoiceType !== type) throw new Error(`${Label(type)} not found`);
}

// ---------------------------------------------------------------- totals

/** CGST/SGST/IGST breakup from the note's lines and the seller / buyer states. */
async function computeBreakupForData(data: any): Promise<GstBreakup> {
  const [company, customer] = await Promise.all([
    prisma.companyProfile.findUnique({
      where: { id: data.companyId },
      select: { gstRegistrationNo: true, sezTaxRate: true, address: true },
    }),
    prisma.customerProfile.findUnique({
      where: { id: data.customerId },
      select: { gstin: true, placeOfSupply: true, isSez: true },
    }),
  ]);
  return computeGstBreakup({
    // Same per-line rate rule as the note form (noteLineGstRate), so its line tax matches.
    lines: (data.items || []).map((it: any) => ({
      amount: Number(it.amount) || 0,
      taxRate: noteLineGstRate(it, data.taxRate),
    })),
    taxRatePercent: Number(data.taxRate) || 0,
    ...invoiceGstContext(company, customer),
  });
}

/** Header totals stored on save, from the server-side breakup (the client's totals are display only). */
function totalsFromBreakup(data: { roundOff?: unknown; taxRate?: unknown }, breakup: GstBreakup) {
  const amountBeforeTax = breakup.totals.taxable;
  const taxAmount = breakup.totals.tax;
  const roundOff = Number(data.roundOff || 0);
  const taxRate = Number(data.taxRate) > 0
    ? Number(data.taxRate)
    : (amountBeforeTax > 0 && taxAmount > 0 ? Math.round((taxAmount / amountBeforeTax) * 10000) / 100 : 0);
  return { amountBeforeTax, taxRate, taxAmount, roundOff, amountAfterTax: invoiceGrandTotal(amountBeforeTax, taxAmount, roundOff) };
}

function itemWithGst(item: any, line: { gstRate: number; cgstAmount: number; sgstAmount: number; igstAmount: number } | undefined) {
  const lineTax = Math.round(((line?.cgstAmount ?? 0) + (line?.sgstAmount ?? 0) + (line?.igstAmount ?? 0) + Number.EPSILON) * 100) / 100;
  return {
    lineNo: item.lineNo,
    // Trim before the null-coalesce: a whitespace-only workOrderNo is not a real reference and would fail the foreign key.
    workOrderNo: item.workOrderNo?.trim() || null,
    partId: item.partId?.trim() || null,
    description: item.description?.trim() || null,
    quantity: item.quantity,
    uomId: item.uomId?.trim() || null,
    unitPrice: item.unitPrice,
    amount: item.amount,
    remark: item.remark?.trim() || null,
    hsnCode: item.hsnCode?.trim() || null,
    taxTypeId: item.taxTypeId || null,
    taxAmount: lineTax,
    gstRate: line?.gstRate ?? 0,
    cgstAmount: line?.cgstAmount ?? 0,
    sgstAmount: line?.sgstAmount ?? 0,
    igstAmount: line?.igstAmount ?? 0,
  };
}

/** Everything the server computes from a submitted form before writing a note. */
async function prepare(type: NoteType, data: any, opts: { skipCreditLimit?: boolean } = {}) {
  if (!Array.isArray(data.items) || data.items.length === 0) {
    throw new Error(`Add at least one line to the ${label(type)}.`);
  }
  const paymentTerm = data.paymentTermId
    ? await prisma.paymentTermProfile.findUnique({ where: { id: data.paymentTermId } })
    : null;
  const invoiceDate = new Date(data.invoiceDate);
  const dueDate = new Date(invoiceDate);
  if (paymentTerm) dueDate.setDate(dueDate.getDate() + paymentTerm.days);

  const breakup = await computeBreakupForData(data);
  const totals = totalsFromBreakup(data, breakup);

  // The original invoice must be a submitted invoice of the same customer and currency.
  const original = data.originalInvoiceId
    ? await prisma.invoice.findUnique({ where: { id: data.originalInvoiceId } })
    : null;
  const blocked = noteSourceBlockReason(original, data, label(type));
  if (blocked) throw new Error(blocked);
  // Early feedback only; submitNote re-checks under the invoice lock.
  if (type === "Credit Note" && !opts.skipCreditLimit) {
    const tooMuch = creditNoteLimitError(totals.amountAfterTax, original!);
    if (tooMuch) throw new Error(tooMuch);
  }

  const header = {
    invoiceDate,
    dueDate,
    companyId: data.companyId,
    invoiceType: type,
    customerId: data.customerId,
    contactPersonId: data.contactPersonId,
    tel: data.tel || null,
    fax: data.fax || null,
    email: data.email || null,
    billToId: data.billToId || null,
    shipToId: data.shipToId || null,
    consigneeName: data.consigneeName || null,
    consigneeGstin: data.consigneeGstin || null,
    consigneePhone: data.consigneePhone || null,
    consigneeState: data.consigneeState || null,
    consigneeCountry: data.consigneeCountry || "India",
    paymentTermId: data.paymentTermId,
    currencyId: data.currencyId,
    exchangeRate: data.exchangeRate,
    amountBeforeTax: totals.amountBeforeTax,
    taxTypeId: data.taxTypeId || null,
    taxRate: totals.taxRate,
    taxAmount: totals.taxAmount,
    amountAfterTax: totals.amountAfterTax,
    roundOff: totals.roundOff,
    bankDetails: data.bankDetails || null,
    remark: data.remark || null,
    preparedById: data.preparedById,
    poNo: data.poNo || null,
    vehicleNumber: data.vehicleNumber || null,
    originalInvoiceId: original!.id,
    supplyType: breakup.supplyType,
    cgstAmount: breakup.totals.cgst,
    sgstAmount: breakup.totals.sgst,
    igstAmount: breakup.totals.igst,
  };
  const items = data.items.map((item: any, i: number) => itemWithGst(item, breakup.lines[i]));
  return { header, items, total: totals.amountAfterTax };
}

// ---------------------------------------------------------------- credit on the invoice

/**
 * Takes a submitted credit note's applied credit back off its original invoice
 * (void / revise). The caller holds the invoice lock, then the note lock.
 */
async function releaseCredit(tx: Tx, note: { originalInvoiceId: string | null; creditApplied: Prisma.Decimal; invoiceNo: string }) {
  const applied = new D(note.creditApplied);
  if (applied.lte(0)) return;
  if (!note.originalInvoiceId) {
    throw new Error(`Credit note ${note.invoiceNo} has applied credit but no original invoice. Contact an administrator.`);
  }
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: note.originalInvoiceId } });
  if (!CREDIT_HOLDING_STATUSES.includes(inv.status)) {
    // Invoice revise re-points notes to the live row and void is blocked while notes exist.
    throw new Error(`Invoice ${inv.invoiceNo} is ${inv.status}; its credit cannot be released. Contact an administrator.`);
  }
  const credit = new D(inv.creditApplied);
  const newCredit = D.max(0, credit.minus(applied));
  const newBalance = new D(inv.balanceDue).plus(credit.minus(newCredit));
  await tx.invoice.update({
    where: { id: inv.id },
    data: {
      creditApplied: newCredit,
      balanceDue: newBalance,
      // A draft revision keeps its Draft status; a submitted one follows its settlement.
      ...(inv.status === "Draft"
        ? {}
        : { status: invoicePaymentStatus(inv.amountPaid, newBalance.toNumber(), newCredit.toNumber()) }),
    },
  });
}

/**
 * Locks the note's original invoice, then the note, and returns the note as read
 * under the lock. Fails if the note was re-pointed meanwhile (invoice revised).
 */
async function lockNote(tx: Tx, id: string, type: NoteType) {
  const head = await tx.invoice.findUnique({ where: { id }, select: { invoiceType: true, originalInvoiceId: true } });
  assertNote(head, type);
  if (head.originalInvoiceId) await lockInvoiceRow(tx, head.originalInvoiceId);
  await lockInvoiceRow(tx, id);
  const note = await tx.invoice.findUniqueOrThrow({ where: { id } });
  if (note.originalInvoiceId !== head.originalInvoiceId) {
    throw new Error("The original invoice changed meanwhile (it was revised). Reload and try again.");
  }
  return note;
}

// ---------------------------------------------------------------- reads

const LIST_INCLUDE = {
  customer: { select: { customerName: true } },
  currency: { select: { code: true } },
  originalInvoice: { select: { id: true, invoiceNo: true } },
  _count: { select: { receipts: { where: { status: { not: "Void" } } } } },
} satisfies Prisma.InvoiceInclude;

export function listNotes(type: NoteType) {
  return prisma.invoice.findMany({
    where: { invoiceType: type },
    orderBy: { createdAt: "desc" },
    include: LIST_INCLUDE,
  });
}

export async function getNote(type: NoteType, id: string) {
  const note = await prisma.invoice.findUnique({
    where: { id },
    include: {
      company: true,
      customer: true,
      contactPerson: true,
      billTo: true,
      shipTo: true,
      paymentTerm: true,
      currency: true,
      taxType: true,
      preparedBy: true,
      originalInvoice: {
        select: {
          id: true, invoiceNo: true, invoiceDate: true, status: true,
          amountAfterTax: true, amountPaid: true, creditApplied: true, balanceDue: true,
        },
      },
      _count: { select: { receipts: { where: { status: { not: "Void" } } } } },
      items: { orderBy: { lineNo: "asc" } },
      // Legacy notes were linked to delivery orders; shown read-only, dropped on the next save.
      deliveryOrders: { include: { deliveryOrder: { include: { salesOrder: { select: { orderNo: true } } } } } },
    },
  });
  assertNote(note, type);
  return note;
}

/**
 * Customer invoices a note can be raised against (all customers, or one), with
 * their lines so the form can copy them. `includeId` keeps the note's current
 * invoice in the list even when it no longer qualifies (so an old link still displays).
 */
export function listNoteSourceInvoices(customerId?: string | null, includeId?: string | null) {
  return prisma.invoice.findMany({
    where: {
      invoiceType: "Customer Invoice",
      ...(customerId ? { customerId } : {}),
      OR: [
        { status: { in: [...NOTE_SOURCE_INVOICE_STATUSES] } },
        ...(includeId ? [{ id: includeId }] : []),
      ],
    },
    orderBy: { invoiceDate: "desc" },
    select: {
      id: true, invoiceNo: true, invoiceDate: true, status: true, invoiceType: true,
      customerId: true, companyId: true, currencyId: true, exchangeRate: true,
      customer: { select: { customerName: true } },
      amountAfterTax: true, amountPaid: true, creditApplied: true, balanceDue: true,
      taxTypeId: true, taxRate: true, paymentTermId: true, poNo: true,
      contactPersonId: true, tel: true, fax: true, email: true, billToId: true, shipToId: true,
      consigneeName: true, consigneeGstin: true, consigneePhone: true, consigneeState: true, consigneeCountry: true,
      items: {
        orderBy: { lineNo: "asc" },
        select: {
          lineNo: true, workOrderNo: true, partId: true, description: true, quantity: true, uomId: true,
          unitPrice: true, amount: true, hsnCode: true, taxTypeId: true, gstRate: true,
        },
      },
    },
  });
}

// ---------------------------------------------------------------- writes

export async function createNote(type: NoteType, data: any) {
  const { header, items, total } = await prepare(type, data);
  // The number is taken and the note written in one transaction: the counter's row lock only holds that long.
  return prisma.$transaction(async (tx) => {
    const invoiceNo = await nextDocumentNo(tx, DOC_CODE[type], {
      companyId: data.companyId,
      isTaken: async (no) => (await tx.invoice.count({ where: { invoiceNo: no } })) > 0,
      sequence: requestedSequence(data),
    });
    return tx.invoice.create({
      data: { ...header, invoiceNo, revision: 0, balanceDue: total, status: "Draft", items: { create: items } },
    });
  });
}

export async function updateNote(type: NoteType, id: string, data: any) {
  const existing = await prisma.invoice.findUnique({
    where: { id },
    select: { invoiceType: true, status: true, amountPaid: true },
  });
  assertNote(existing, type);
  if (existing.status !== "Draft") throw new Error(`Only draft ${label(type)}s can be edited.`);
  const { header, items, total } = await prepare(type, data);

  // Keep what was already received (a revised debit note carries its predecessor's payments).
  const balance = balanceDueAfterRecalc(total, existing.amountPaid, label(type));
  if (!balance.ok) throw new Error(balance.error);

  return prisma.$transaction(async (tx) => {
    // Conditional on still being Draft, so a concurrent submit wins cleanly.
    const res = await tx.invoice.updateMany({ where: { id, status: "Draft" }, data: { ...header, balanceDue: balance.balanceDue } });
    if (res.count !== 1) throw new Error(`Only draft ${label(type)}s can be edited.`);
    return tx.invoice.update({
      where: { id },
      data: {
        items: { deleteMany: {}, create: items },
        // Notes no longer link delivery orders (that blocked the DOs from being invoiced); drop legacy links.
        deliveryOrders: { deleteMany: {} },
      },
    });
  });
}

/** Draft -> Submitted. A credit note's credit is applied to its original invoice here. */
export async function submitNote(type: NoteType, id: string) {
  return prisma.$transaction(async (tx) => {
    const note = await lockNote(tx, id, type);
    if (note.status !== "Draft") throw new Error(`Only draft ${label(type)}s can be submitted.`);

    const inv = note.originalInvoiceId
      ? await tx.invoice.findUnique({ where: { id: note.originalInvoiceId } })
      : null;
    const blocked = noteSourceBlockReason(inv, note, label(type));
    if (blocked) throw new Error(inv ? blocked : `${blocked} Edit the draft and pick it first.`);

    if (type === "Debit Note") {
      // "Submitted" unless payments were carried over from a previous revision.
      const status = invoicePaymentStatus(note.amountPaid, note.balanceDue);
      await tx.invoice.update({ where: { id }, data: { status } });
      return { status, applied: 0 };
    }

    const tooMuch = creditNoteLimitError(note.amountAfterTax, inv!);
    if (tooMuch) throw new Error(tooMuch);

    const applied = creditToApply(note.amountAfterTax, inv!.balanceDue);
    if (applied > 0) {
      const newCredit = new D(inv!.creditApplied).plus(applied);
      const newBalance = new D(inv!.balanceDue).minus(applied);
      await tx.invoice.update({
        where: { id: inv!.id },
        data: {
          creditApplied: newCredit,
          balanceDue: newBalance,
          status: invoicePaymentStatus(inv!.amountPaid, newBalance.toNumber(), newCredit.toNumber()),
        },
      });
    }
    await tx.invoice.update({
      where: { id },
      data: {
        status: "Submitted",
        creditApplied: applied,
        // What could not come off the invoice (it was already paid) is credit owed to the customer.
        balanceDue: new D(note.amountAfterTax).minus(applied),
      },
    });
    return { status: "Submitted", applied };
  });
}

export async function voidNote(type: NoteType, id: string) {
  return prisma.$transaction(async (tx) => {
    const note = await lockNote(tx, id, type);
    const activeReceipts = await tx.receipt.count({ where: { invoiceId: id, status: { not: "Void" } } });
    const blocked = invoiceVoidBlockReason(note, activeReceipts, type);
    if (blocked) throw new Error(blocked);
    await releaseCredit(tx, note);
    await tx.invoice.update({ where: { id }, data: { status: "Void", creditApplied: 0 } });
  });
}

/** Submitted -> Old Version + a new Draft revision. A credit note's credit is released until the revision is submitted. */
export async function reviseNote(type: NoteType, id: string, data: any) {
  // The old revision's credit is still on the invoice until released below, so the
  // limit is left to submitNote (which checks it under the invoice lock).
  const { header, items, total } = await prepare(type, data, { skipCreditLimit: true });
  return prisma.$transaction(async (tx) => {
    const old = await lockNote(tx, id, type);
    const blocked = invoiceReviseBlockReason(old, type);
    if (blocked) throw new Error(blocked);

    // A revision keeps the original's number and only bumps the -R tail.
    const revision = old.revision + 1;
    const invoiceNo = withRevision(old.invoiceNo, revision);

    // Debit note payments carry over: receipts are re-pointed below and amountPaid moves with them.
    const balance = balanceDueAfterRecalc(total, old.amountPaid, label(type));
    if (!balance.ok) throw new Error(balance.error);

    await releaseCredit(tx, old);
    await tx.invoice.update({ where: { id }, data: { status: "Old Version", creditApplied: 0 } });

    const created = await tx.invoice.create({
      data: {
        ...header,
        invoiceNo,
        revision,
        amountPaid: old.amountPaid,
        balanceDue: balance.balanceDue,
        status: "Draft",
        items: { create: items },
      },
    });
    // Draft and Confirmed receipts follow the live revision.
    await tx.receipt.updateMany({ where: { invoiceId: id, status: { not: "Void" } }, data: { invoiceId: created.id } });
    return created;
  });
}

// ---------------------------------------------------------------- e-invoice

/** Parse an IRP ack date ("YYYY-MM-DD HH:mm:ss") into a Date, else null. */
function parseAckDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s.replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
}

/** Report a submitted note to the IRP (CRN / DBN, citing the original invoice). */
export async function generateNoteEInvoice(type: NoteType, id: string) {
  const note = await prisma.invoice.findUnique({
    where: { id },
    include: {
      company: true,
      customer: { include: { addresses: true } },
      billTo: true,
      originalInvoice: { select: { invoiceNo: true, invoiceDate: true } },
      items: { orderBy: { lineNo: "asc" }, include: { uom: true, part: true } },
    },
  });
  assertNote(note, type);
  if (note.status !== "Submitted") throw new Error(`Only submitted ${label(type)}s can be reported to the IRP.`);
  if (note.einvoiceStatus === "Generated" && note.irn) throw new Error(`An IRN already exists for this ${label(type)}.`);

  const input = { invoice: note, company: note.company, customer: note.customer, billToAddress: note.billTo };
  const issues = collectEInvoiceIssues(input);
  if (issues.length) throw new Error("Cannot generate e-invoice:\n- " + issues.join("\n- "));

  const { payload } = prepareEInvoicePayload(input);
  let result;
  try {
    result = await generateIrn(payload);
  } catch (e: any) {
    const msg = e instanceof IrpError ? e.message : e?.message || String(e);
    await prisma.invoice.update({ where: { id }, data: { einvoiceStatus: "Failed", einvoiceError: msg.slice(0, 1000) } });
    throw new Error(`IRP rejected the ${label(type)}: ${msg}`);
  }

  return prisma.invoice.update({
    where: { id },
    data: {
      einvoiceStatus: "Generated",
      irn: result.irn,
      ackNo: result.ackNo || null,
      ackDate: parseAckDate(result.ackDate),
      signedInvoice: result.signedInvoice || null,
      signedQrCode: result.signedQrCode || null,
      ewbNo: result.ewbNo || null,
      einvoiceGeneratedAt: new Date(),
      einvoiceError: null,
    },
  });
}

/** Cancel an IRN. reasonCode: 1 Duplicate, 2 Data entry mistake, 3 Order cancelled, 4 Others. */
export async function cancelNoteEInvoice(type: NoteType, id: string, reasonCode: string, remark: string) {
  const note = await prisma.invoice.findUnique({ where: { id } });
  assertNote(note, type);
  if (note.einvoiceStatus !== "Generated" || !note.irn) throw new Error(`This ${label(type)} has no active IRN to cancel.`);
  try {
    await cancelIrn({ irn: note.irn, reasonCode: reasonCode || "4", remark: remark || "Cancelled" });
  } catch (e: any) {
    const msg = e instanceof IrpError ? e.message : e?.message || String(e);
    throw new Error(`IRP cancel failed: ${msg}`);
  }
  return prisma.invoice.update({
    where: { id },
    data: { einvoiceStatus: "Cancelled", einvoiceCancelledAt: new Date(), einvoiceCancelReason: remark || null },
  });
}
