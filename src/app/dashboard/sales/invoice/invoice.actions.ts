"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { nextDocumentNo, requestedSequence } from "@/lib/document-numbering";
import { withRevision } from "@/lib/document-numbering.config";
import { computeGstBreakup, invoiceGstContext, invoiceGrandTotal } from "@/lib/gst";
import { balanceDueAfterRecalc, invoicePaymentStatus } from "@/lib/invoice-payment";
import { invoiceDocLabel, invoiceReviseBlockReason, invoiceVoidBlockReason } from "./inv-status";
import type { GstBreakup } from "@/lib/gst";
import { ProductionStatus, RecordStatus } from "@/lib/status";
import {
  collectEInvoiceIssues,
  prepareEInvoicePayload,
  generateIrn,
  cancelIrn,
  IrpError,
} from "@/lib/einvoice";

/** Credit / debit notes that still count against an invoice (not void, not superseded). */
const ACTIVE_NOTES = { status: { notIn: ["Void", "Old Version"] } };

function formatUserFriendlyError(error: any): string {
  const msg = error?.message || String(error);
  if (msg.includes("Foreign key constraint violated")) {
    return "A related record (like customer or contact person) could not be found or was invalid. Please check your selections.";
  }
  if (msg.includes("Unique constraint failed")) {
    return "A record with this information already exists.";
  }
  return msg;
}


/**
 * Compute the CGST/SGST/IGST breakup for an invoice being saved, from its flat
 * tax rate and the seller/buyer state codes. Fetches the company + customer so
 * the supply type (intra vs inter) can be derived.
 */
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

  let taxRatePercent = Number(data.taxRate) || 0;
  if (taxRatePercent === 0 && data.taxTypeId) {
    const tax = await prisma.taxProfile.findUnique({
      where: { id: data.taxTypeId },
      select: { taxRate: true }
    });
    if (tax) taxRatePercent = Number(tax.taxRate) || 0;
  }
  if (taxRatePercent === 0 && data.items?.length > 0) {
    const itemWithRate = data.items.find((it: any) => Number(it.taxRate) > 0);
    if (itemWithRate) taxRatePercent = Number(itemWithRate.taxRate) || 0;
  }

  // Pre-fetch tax profiles for any items with taxTypeId but no taxRate
  const missingTaxTypeIds = Array.from(new Set(
    (data.items || [])
      .filter((it: any) => (it.taxRate === undefined || isNaN(Number(it.taxRate)) || Number(it.taxRate) === 0) && it.taxTypeId)
      .map((it: any) => it.taxTypeId)
  )) as string[];

  const itemTaxMap = new Map<string, number>();
  if (missingTaxTypeIds.length > 0) {
    const taxes = await prisma.taxProfile.findMany({
      where: { id: { in: missingTaxTypeIds } },
      select: { id: true, taxRate: true }
    });
    taxes.forEach((t) => itemTaxMap.set(t.id, Number(t.taxRate)));
  }

  return computeGstBreakup({
    lines: (data.items || []).map((it: any) => {
      let r = Number(it.taxRate);
      if ((isNaN(r) || r === 0) && it.taxTypeId && itemTaxMap.has(it.taxTypeId)) {
        r = itemTaxMap.get(it.taxTypeId)!;
      }
      return {
        amount: Number(it.amount) || 0,
        taxRate: !isNaN(r) && r > 0 ? r : (taxRatePercent > 0 ? taxRatePercent : 0),
      };
    }),
    taxRatePercent,
    // Same seller/POS/SEZ inputs the invoice form uses for its CGST+SGST vs IGST display.
    ...invoiceGstContext(company, customer),
  });
}

/** Merge a computed line breakup into an invoice item's create payload. */
function itemWithGst(item: any, line: { gstRate: number; cgstAmount: number; sgstAmount: number; igstAmount: number } | undefined) {
  const lineTax = Math.round(((line?.cgstAmount ?? 0) + (line?.sgstAmount ?? 0) + (line?.igstAmount ?? 0) + Number.EPSILON) * 100) / 100;
  return {
    lineNo: item.lineNo,
    // Trim before the null-coalesce: a whitespace-only workOrderNo is not a
    // real reference and would fail the foreign key.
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

export async function getInvoices() {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { invoiceType: "Customer Invoice" },
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { customerName: true } },
        currency: { select: { code: true } },
        _count: { select: { receipts: { where: { status: { not: "Void" } } }, notes: { where: ACTIVE_NOTES } } },
      },
    });
    return { success: true, data: JSON.parse(JSON.stringify(invoices)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getInvoice(id: string) {
  try {
    const invoice = await prisma.invoice.findUnique({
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
        salesOrder: { select: { id: true, orderNo: true } },
        _count: { select: { receipts: { where: { status: { not: "Void" } } }, notes: { where: ACTIVE_NOTES } } },
        notes: {
          where: ACTIVE_NOTES,
          orderBy: { invoiceDate: "asc" },
          select: { id: true, invoiceNo: true, invoiceType: true, invoiceDate: true, status: true, amountAfterTax: true, creditApplied: true },
        },
        items: {
          orderBy: { lineNo: "asc" },
          include: {
            part: true,
            uom: true,
            taxType: true,
            workOrder: true,
          },
        },
        deliveryOrders: {
          include: {
            deliveryOrder: {
              include: {
                salesOrder: { select: { orderNo: true } },
              },
            },
          },
        },
      },
    });
    if (!invoice) throw new Error("Invoice not found");
    return { success: true, data: JSON.parse(JSON.stringify(invoice)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getInvoiceFormData() {
  try {
    const [companies, customers, paymentTerms, currencies, taxes, employees, uoms, parts, banks] = await Promise.all([
      prisma.companyProfile.findMany({ where: { status: "Active" } }),
      prisma.customerProfile.findMany({ where: { status: "Active" }, include: { addresses: true, contactPersons: true } }),
      prisma.paymentTermProfile.findMany({ where: { status: "Active" } }),
      prisma.currency.findMany({ where: { status: "Active" } }),
      prisma.taxProfile.findMany({ where: { status: "Active" } }),
      prisma.employee.findMany({ where: { status: RecordStatus.Active }, include: { user: true } }),
      prisma.uomProfile.findMany({ where: { status: "Active" } }),
      prisma.finishedGoodProfile.findMany({ where: { status: "Active" } }),
      prisma.bankProfile.findMany({ where: { status: "Active" } })
    ]);
    
    return { 
      success: true, 
      data: JSON.parse(JSON.stringify({ companies, customers, paymentTerms, currencies, taxes, employees, uoms, parts, banks }))
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getPendingDOs(customerId: string, currentInvoiceId?: string) {
  try {
    // Fetch DOs for this customer that are 'Submitted' and not yet linked to another active
    // customer invoice. Links from credit / debit notes (legacy) do not count: a note adjusts
    // an invoice, it does not bill the delivery.
    const dos = await prisma.deliveryOrder.findMany({
      where: {
        customerId,
        status: "Submitted",
        OR: [
          {
            invoiceLinks: {
              none: {
                invoice: {
                  invoiceType: "Customer Invoice",
                  status: { notIn: ["Void", "Old Version"] },
                },
              },
            },
          },
          ...(currentInvoiceId ? [{
            invoiceLinks: {
              some: {
                invoiceId: currentInvoiceId,
              },
            },
          }] : []),
        ],
      },
      include: {
        items: true,
        salesOrder: { select: { orderNo: true } },
      },
    });
    return { success: true, data: JSON.parse(JSON.stringify(dos)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function getDOItemsForInvoice(doIds: string[]) {
  try {
    // Fetch items from the selected DOs and calculate pricing based on Sales Order
    const doItems = await prisma.deliveryOrderItem.findMany({
      where: {
        deliveryOrderId: { in: doIds },
      },
      include: {
        workOrder: {
          include: {
            customer: true,
          },
        },
        deliveryOrder: {
          include: {
            salesOrder: {
              include: {
                taxType: true,
                items: {
                  include: {
                    batches: true,
                    part: true,
                    uom: true,
                  },
                },
              },
            },
          },
        },
        uom: true,
      },
    });

    const processedItems = doItems.map((item, index) => {
      // Find matching SO item based on Work Order
      // Work Order usually links to SalesOrderItemBatch which links to SalesOrderItem
      let soUnitPrice = 0;
      let partId = null;
      let description = item.workOrder?.jobDescription || "";
      let hsnCode = "";
      let taxTypeId = item.deliveryOrder?.salesOrder?.taxTypeId || null;
      let taxRate = item.deliveryOrder?.salesOrder?.taxRate || 0;

      const soItems = item.deliveryOrder?.salesOrder?.items || [];
      for (const soItem of soItems) {
        const batch = soItem.batches.find((b) => b.workOrderNo === item.workOrderNo);
        if (batch) {
          soUnitPrice = Number(soItem.unitPrice || 0);
          partId = soItem.partId;
          if (soItem.part) {
            description = description || soItem.part.description || "";
          }
          break;
        }
      }

      const quantity = Number(item.quantity || 0);
      const amount = Math.round((quantity * soUnitPrice + Number.EPSILON) * 100) / 100;

      return {
        lineNo: index + 1,
        workOrderNo: item.workOrderNo,
        partId,
        description,
        quantity,
        uomId: item.uomId,
        unitPrice: soUnitPrice,
        amount,
        // Carry the DO line's description onto the invoice line's description field
        remark: item.description || "",
        hsnCode,
        taxTypeId,
        taxRate,
      };
    });

    return { success: true, data: processedItems };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/** Sales Orders a customer's invoice may reference (anything not voided or superseded). */
export async function getSalesOrdersForInvoice(customerId: string) {
  try {
    const orders = await prisma.salesOrder.findMany({
      where: { customerId, status: { notIn: ["Void", "Old Version"] } },
      orderBy: { date: "desc" },
      select: { id: true, orderNo: true, status: true, paymentTermId: true },
    });
    return { success: true, data: orders };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Completed Work Orders of a customer that are not yet billed, for the invoice
 * line type-ahead. Each row carries its Sales Order line's price / UOM / tax and
 * the customer PO so picking a WO (by WO No, PO No or description) fills the line.
 *
 * A WO counts as billed when it is on any live customer invoice (not Void / Old
 * Version). `excludeInvoiceId` is the invoice being edited, whose own lines must
 * stay pickable.
 */
export async function getCompletedWorkOrdersForCustomer(customerId: string, excludeInvoiceId?: string) {
  try {
    if (!customerId) return { success: true, data: [] };

    const workOrders = await prisma.workOrder.findMany({
      where: { customerId, status: ProductionStatus.Completed },
      orderBy: { workOrderNo: "desc" },
      select: {
        workOrderNo: true,
        jobDescription: true,
        partName: true,
        quantity: true,
        finalApprovedQty: true,
        customerPoRef: true,
      },
    });
    if (workOrders.length === 0) return { success: true, data: [] };
    const woNos = workOrders.map((w) => w.workOrderNo);

    const billed = await prisma.invoiceItem.findMany({
      where: {
        workOrderNo: { in: woNos },
        invoice: {
          invoiceType: "Customer Invoice",
          status: { notIn: ["Void", "Old Version"] },
          ...(excludeInvoiceId ? { id: { not: excludeInvoiceId } } : {}),
        },
      },
      select: { workOrderNo: true },
    });
    const billedSet = new Set(billed.map((b) => b.workOrderNo));

    const batches = await prisma.salesOrderItemBatch.findMany({
      where: {
        workOrderNo: { in: woNos },
        salesOrderItem: { salesOrder: { customerId, status: { notIn: ["Void", "Old Version"] } } },
      },
      select: {
        workOrderNo: true,
        salesOrderItem: {
          select: {
            unitPrice: true,
            uomId: true,
            partId: true,
            part: { select: { partNo: true, description: true } },
            salesOrder: {
              select: { id: true, orderNo: true, customerPoRef: true, taxTypeId: true, taxRate: true, revision: true },
            },
          },
        },
      },
    });
    // A WO normally sits on one SO line; if a revision left several, take the latest revision.
    const lineByWo = new Map<string, (typeof batches)[number]["salesOrderItem"]>();
    for (const b of batches) {
      const wo = b.workOrderNo?.trim();
      if (!wo) continue;
      const prev = lineByWo.get(wo);
      if (!prev || b.salesOrderItem.salesOrder.revision > prev.salesOrder.revision) lineByWo.set(wo, b.salesOrderItem);
    }

    const data = workOrders
      .filter((wo) => !billedSet.has(wo.workOrderNo))
      .map((wo) => {
        const line = lineByWo.get(wo.workOrderNo);
        const so = line?.salesOrder;
        return {
          workOrderNo: wo.workOrderNo,
          partId: line?.partId || "",
          partNo: line?.part?.partNo || "",
          description: wo.jobDescription || line?.part?.description || line?.part?.partNo || wo.partName || "",
          quantity: Number(wo.finalApprovedQty ?? wo.quantity ?? 0),
          unitPrice: Number(line?.unitPrice || 0),
          uomId: line?.uomId || "",
          poNo: wo.customerPoRef || so?.customerPoRef || "",
          salesOrderId: so?.id || "",
          salesOrderNo: so?.orderNo || "",
          taxTypeId: so?.taxTypeId || "",
          taxRate: Number(so?.taxRate || 0),
        };
      });
    return { success: true, data };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function createInvoice(data: any) {
  try {
    // Calculate Due Date based on Payment Term
    const paymentTerm = await prisma.paymentTermProfile.findUnique({
      where: { id: data.paymentTermId },
    });

    const invoiceDate = new Date(data.invoiceDate);
    const dueDate = new Date(invoiceDate);
    if (paymentTerm) {
      dueDate.setDate(dueDate.getDate() + paymentTerm.days);
    }

    const breakup = await computeBreakupForData(data);
    const finalTaxRate = Number(data.taxRate) > 0
      ? Number(data.taxRate)
      : (breakup.totals.taxable > 0 && breakup.totals.tax > 0
          ? Math.round((breakup.totals.tax / breakup.totals.taxable) * 10000) / 100
          : (data.items?.find((it: any) => Number(it.taxRate) > 0)?.taxRate || 0));

    const finalAmountBeforeTax = breakup.totals.taxable;
    const finalTaxAmount = breakup.totals.tax;
    const finalRoundOff = Number(data.roundOff || 0);
    const finalAmountAfterTax = invoiceGrandTotal(finalAmountBeforeTax, finalTaxAmount, finalRoundOff);

    // The number is taken and the invoice written in one transaction: the
    // counter's row lock only holds for as long as the transaction does.
    const invoice = await prisma.$transaction(async (tx) => {
      const invoiceNo = await nextDocumentNo(tx, "INVOICE", {
        companyId: data.companyId,
        isTaken: async (no) => (await tx.invoice.count({ where: { invoiceNo: no } })) > 0,
        sequence: requestedSequence(data),
      });

      return tx.invoice.create({
        data: {
          invoiceNo,
          revision: 0,
          invoiceDate,
          companyId: data.companyId,
          invoiceType: data.invoiceType,
          customerId: data.customerId,
          contactPersonId: data.contactPersonId || null,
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
          dueDate,
          currencyId: data.currencyId,
          exchangeRate: data.exchangeRate,
          amountBeforeTax: finalAmountBeforeTax,
          taxTypeId: data.taxTypeId || null,
          taxRate: finalTaxRate,
          taxAmount: finalTaxAmount,
          amountAfterTax: finalAmountAfterTax,
          balanceDue: finalAmountAfterTax,
          roundOff: finalRoundOff,
          bankDetails: data.bankDetails || null,
          remark: data.remark || null,
          preparedById: data.preparedById,
          poNo: data.poNo || null,
          vehicleNumber: data.vehicleNumber || null,
          salesOrderId: data.salesOrderId || null,
          status: "Draft",
          supplyType: breakup.supplyType,
          cgstAmount: breakup.totals.cgst,
          sgstAmount: breakup.totals.sgst,
          igstAmount: breakup.totals.igst,
          items: {
            create: data.items.map((item: any, i: number) => itemWithGst(item, breakup.lines[i])),
          },
          deliveryOrders: {
            create: (data.doIds || []).map((doId: string) => ({
              deliveryOrderId: doId,
            })),
          },
        },
      });
    });

    revalidatePath("/dashboard/sales/invoice");
    return { success: true, data: JSON.parse(JSON.stringify(invoice)) };
  } catch (error: any) {
    return { success: false, error: formatUserFriendlyError(error) };
  }
}

export async function updateInvoice(id: string, data: any) {
  try {
    const paymentTerm = await prisma.paymentTermProfile.findUnique({
      where: { id: data.paymentTermId },
    });
    
    const invoiceDate = new Date(data.invoiceDate);
    const dueDate = new Date(invoiceDate);
    if (paymentTerm) {
      dueDate.setDate(dueDate.getDate() + paymentTerm.days);
    }

    const breakup = await computeBreakupForData(data);
    const finalTaxRate = Number(data.taxRate) > 0
      ? Number(data.taxRate)
      : (breakup.totals.taxable > 0 && breakup.totals.tax > 0
          ? Math.round((breakup.totals.tax / breakup.totals.taxable) * 10000) / 100
          : (data.items?.find((it: any) => Number(it.taxRate) > 0)?.taxRate || 0));

    const finalAmountBeforeTax = breakup.totals.taxable;
    const finalTaxAmount = breakup.totals.tax;
    const finalRoundOff = Number(data.roundOff || 0);
    const finalAmountAfterTax = invoiceGrandTotal(finalAmountBeforeTax, finalTaxAmount, finalRoundOff);

    // Keep what was already received and credited (a revised draft carries its
    // predecessor's payments and credit notes): balance = total - paid - credited.
    const existing = await prisma.invoice.findUnique({ where: { id }, select: { amountPaid: true, creditApplied: true } });
    if (!existing) throw new Error("Invoice not found");
    const balance = balanceDueAfterRecalc(finalAmountAfterTax, existing.amountPaid, "invoice", existing.creditApplied);
    if (!balance.ok) throw new Error(balance.error);

    const invoice = await prisma.invoice.update({
      where: { id },
      data: {
        invoiceDate,
        companyId: data.companyId,
        invoiceType: data.invoiceType,
        customerId: data.customerId,
        contactPersonId: data.contactPersonId || null,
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
        dueDate,
        currencyId: data.currencyId,
        exchangeRate: data.exchangeRate,
        amountBeforeTax: finalAmountBeforeTax,
        taxTypeId: data.taxTypeId || null,
        taxRate: finalTaxRate,
        taxAmount: finalTaxAmount,
        amountAfterTax: finalAmountAfterTax,
        balanceDue: balance.balanceDue,
        roundOff: finalRoundOff,
        bankDetails: data.bankDetails || null,
        remark: data.remark || null,
        preparedById: data.preparedById,
        poNo: data.poNo || null,
        vehicleNumber: data.vehicleNumber || null,
        salesOrderId: data.salesOrderId || null,
        supplyType: breakup.supplyType,
        cgstAmount: breakup.totals.cgst,
        sgstAmount: breakup.totals.sgst,
        igstAmount: breakup.totals.igst,
        items: {
          deleteMany: {},
          create: data.items.map((item: any, i: number) => itemWithGst(item, breakup.lines[i])),
        },
        deliveryOrders: {
          deleteMany: {},
          create: (data.doIds || []).map((doId: string) => ({
            deliveryOrderId: doId,
          })),
        },
      },
    });

    revalidatePath("/dashboard/sales/invoice");
    return { success: true, data: JSON.parse(JSON.stringify(invoice)) };
  } catch (error: any) {
    return { success: false, error: formatUserFriendlyError(error) };
  }
}

export async function submitInvoice(id: string) {
  try {
    const existing = await prisma.invoice.findUnique({
      where: { id },
      select: { amountPaid: true, balanceDue: true, creditApplied: true },
    });
    if (!existing) throw new Error("Invoice not found");
    // "Submitted" unless payments / credit were carried over from a previous revision.
    const status = invoicePaymentStatus(existing.amountPaid, existing.balanceDue, existing.creditApplied);
    await prisma.invoice.update({
      where: { id },
      data: { status },
    });
    revalidatePath("/dashboard/sales/invoice");
    return { success: true, status };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function voidInvoice(id: string) {
  try {
    // Locked like receipts / credit notes do, so no credit note can be submitted against it meanwhile.
    const blocked = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
      const invoice = await tx.invoice.findUnique({
        where: { id },
        select: { status: true, invoiceType: true, amountPaid: true, creditApplied: true, einvoiceStatus: true, irn: true },
      });
      if (!invoice) throw new Error("Invoice not found");
      const activeReceipts = await tx.receipt.count({ where: { invoiceId: id, status: { not: "Void" } } });
      const activeNotes = await tx.invoice.count({ where: { originalInvoiceId: id, ...ACTIVE_NOTES } });
      const reason = invoiceVoidBlockReason({ ...invoice, _count: { notes: activeNotes } }, activeReceipts);
      if (reason) return reason;
      await tx.invoice.update({ where: { id }, data: { status: "Void" } });
      return null;
    });
    if (blocked) return { success: false, error: blocked };
    revalidatePath("/dashboard/sales/invoice");
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function reviseInvoice(id: string, data: any) {
  try {
    const paymentTerm = await prisma.paymentTermProfile.findUnique({
      where: { id: data.paymentTermId },
    });
    
    const invoiceDate = new Date(data.invoiceDate);
    const dueDate = new Date(invoiceDate);
    if (paymentTerm) {
      dueDate.setDate(dueDate.getDate() + paymentTerm.days);
    }

    const breakup = await computeBreakupForData(data);
    const finalTaxRate = Number(data.taxRate) > 0
      ? Number(data.taxRate)
      : (breakup.totals.taxable > 0 && breakup.totals.tax > 0
          ? Math.round((breakup.totals.tax / breakup.totals.taxable) * 10000) / 100
          : (data.items?.find((it: any) => Number(it.taxRate) > 0)?.taxRate || 0));

    const finalAmountBeforeTax = breakup.totals.taxable;
    const finalTaxAmount = breakup.totals.tax;
    const finalRoundOff = Number(data.roundOff || 0);
    const finalAmountAfterTax = invoiceGrandTotal(finalAmountBeforeTax, finalTaxAmount, finalRoundOff);

    const invoice = await prisma.$transaction(async (tx) => {
    // Lock the row before reading it, exactly like receipt confirm / void
    // (src/lib/receipts.ts): lock order is invoice -> receipts everywhere, and
    // no receipt can be confirmed or voided between reading amountPaid here and
    // re-pointing the receipts below.
    await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${id} FOR UPDATE`;
    const oldInvoice = await tx.invoice.findUnique({
      where: { id },
      include: {
        deliveryOrders: true,
      },
    });
    if (!oldInvoice) throw new Error("Invoice not found");
    // Status / active IRN are checked on the locked row (see invoiceReviseBlockReason).
    const blocked = invoiceReviseBlockReason(oldInvoice, oldInvoice.invoiceType);
    if (blocked) throw new Error(blocked);

    // A revision keeps the original's number and only bumps the -R tail, so it
    // does not consume a new sequence from the counter.
    const newRevision = oldInvoice.revision + 1;
    const newInvoiceNo = withRevision(oldInvoice.invoiceNo, newRevision);

    // Payments carry over to the revision: receipts link by invoiceId, so they
    // are re-pointed to the new row below and amountPaid (read under the lock)
    // moves with them. The revision starts as a Draft; submitInvoice derives
    // its status from amountPaid / balanceDue (invoicePaymentStatus).
    const balance = balanceDueAfterRecalc(finalAmountAfterTax, oldInvoice.amountPaid, invoiceDocLabel(oldInvoice.invoiceType), oldInvoice.creditApplied);
    if (!balance.ok) throw new Error(balance.error);

    // Mark old invoice as 'Old Version'
    await tx.invoice.update({
      where: { id },
      data: { status: "Old Version" },
    });

    const created = await tx.invoice.create({
      data: {
        invoiceNo: newInvoiceNo,
        revision: newRevision,
        invoiceDate,
        companyId: data.companyId,
        invoiceType: data.invoiceType,
        customerId: data.customerId,
        contactPersonId: data.contactPersonId || null,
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
        dueDate,
        currencyId: data.currencyId,
        exchangeRate: data.exchangeRate,
        amountBeforeTax: finalAmountBeforeTax,
        taxTypeId: data.taxTypeId || null,
        taxRate: finalTaxRate,
        taxAmount: finalTaxAmount,
        amountAfterTax: finalAmountAfterTax,
        amountPaid: oldInvoice.amountPaid,
        // Applied credit notes carry over like payments; the notes are re-pointed below.
        creditApplied: oldInvoice.creditApplied,
        balanceDue: balance.balanceDue,
        roundOff: finalRoundOff,
        bankDetails: data.bankDetails || null,
        remark: data.remark || null,
        preparedById: data.preparedById,
        poNo: data.poNo || null,
        vehicleNumber: data.vehicleNumber || null,
        salesOrderId: data.salesOrderId || null,
        status: "Draft",
        supplyType: breakup.supplyType,
        cgstAmount: breakup.totals.cgst,
        sgstAmount: breakup.totals.sgst,
        igstAmount: breakup.totals.igst,
        items: {
          create: data.items.map((item: any, i: number) => itemWithGst(item, breakup.lines[i])),
        },
        deliveryOrders: {
          create: oldInvoice.deliveryOrders.map((doLink) => ({
            deliveryOrderId: doLink.deliveryOrderId,
          })),
        },
      },
    });

    // Draft and Confirmed receipts follow the live revision, so confirming or
    // voiding them later updates this invoice, not the Old Version.
    await tx.receipt.updateMany({
      where: { invoiceId: id, status: { not: "Void" } },
      data: { invoiceId: created.id },
    });
    // So do its live credit / debit notes: voiding a credit note later releases
    // its credit on this revision.
    await tx.invoice.updateMany({
      where: { originalInvoiceId: id, ...ACTIVE_NOTES },
      data: { originalInvoiceId: created.id },
    });

    return created;
    });

    revalidatePath("/dashboard/sales/invoice");
    return { success: true, data: JSON.parse(JSON.stringify(invoice)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/** Parse an IRP ack date ("YYYY-MM-DD HH:mm:ss") into a Date, else null. */
function parseAckDate(s: string | undefined): Date | null {
  if (!s) return null;
  const d = new Date(s.replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Generate a GST e-invoice (IRN + signed QR) for a submitted invoice via the
 * NIC IRP. Validates data completeness first and records the IRP response.
 */
export async function generateEInvoice(id: string) {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: {
        company: true,
        customer: { include: { addresses: true } },
        billTo: true,
        items: { orderBy: { lineNo: "asc" }, include: { uom: true, part: true } },
      },
    });
    if (!invoice) return { success: false, error: "Invoice not found" };
    if (invoice.status !== "Submitted") {
      return { success: false, error: "Only Submitted invoices can be reported to the IRP." };
    }
    if (invoice.einvoiceStatus === "Generated" && invoice.irn) {
      return { success: false, error: "An IRN already exists for this invoice." };
    }

    const issues = collectEInvoiceIssues({
      invoice,
      company: invoice.company,
      customer: invoice.customer,
      billToAddress: invoice.billTo,
    });
    if (issues.length) {
      return { success: false, error: "Cannot generate e-invoice:\n- " + issues.join("\n- ") };
    }

    const { payload } = prepareEInvoicePayload({
      invoice,
      company: invoice.company,
      customer: invoice.customer,
      billToAddress: invoice.billTo,
    });

    let result;
    try {
      result = await generateIrn(payload);
    } catch (e: any) {
      const msg = e instanceof IrpError ? e.message : e?.message || String(e);
      await prisma.invoice.update({
        where: { id },
        data: { einvoiceStatus: "Failed", einvoiceError: msg.slice(0, 1000) },
      });
      revalidatePath("/dashboard/sales/invoice");
      return { success: false, error: `IRP rejected the invoice: ${msg}` };
    }

    const updated = await prisma.invoice.update({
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

    revalidatePath("/dashboard/sales/invoice");
    return { success: true, data: JSON.parse(JSON.stringify(updated)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Cancel a previously generated IRN on the IRP. reasonCode: 1 Duplicate,
 * 2 Data entry mistake, 3 Order cancelled, 4 Others.
 */
export async function cancelEInvoice(id: string, reasonCode: string, remark: string) {
  try {
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) return { success: false, error: "Invoice not found" };
    if (invoice.einvoiceStatus !== "Generated" || !invoice.irn) {
      return { success: false, error: "This invoice has no active IRN to cancel." };
    }

    try {
      await cancelIrn({ irn: invoice.irn, reasonCode: reasonCode || "4", remark: remark || "Cancelled" });
    } catch (e: any) {
      const msg = e instanceof IrpError ? e.message : e?.message || String(e);
      return { success: false, error: `IRP cancel failed: ${msg}` };
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        einvoiceStatus: "Cancelled",
        einvoiceCancelledAt: new Date(),
        einvoiceCancelReason: remark || null,
      },
    });

    revalidatePath("/dashboard/sales/invoice");
    return { success: true, data: JSON.parse(JSON.stringify(updated)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}
