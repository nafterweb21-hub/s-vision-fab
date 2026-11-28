/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { nextDocumentNo, requestedSequence } from "@/lib/document-numbering";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "";
    const orderType = searchParams.get("orderType") || "";

    const where: any = {};
    if (search) {
      where.OR = [
        { orderNo: { contains: search } },
        { customer: { customerName: { contains: search } } },
      ];
    }
    if (status && status !== "All") {
      where.status = status;
    }
    if (orderType && orderType !== "All") {
      where.orderType = orderType;
    }

    const orders = await prisma.salesOrder.findMany({
      where,
      include: {
        customer: { select: { customerName: true } },
        salesperson: { select: { name: true } },
        currency: { select: { code: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(orders);
  } catch (error: any) {
    console.error("Sales Order GET Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { items, customerSelection, ...orderDataRest } = body;
    const orderData = { ...orderDataRest };

    // Validation
    const freeTextData = customerSelection?.freeTextPayload || customerSelection?.freeTextData;

    if (!orderData.salespersonId) return NextResponse.json({ error: "Salesperson is required" }, { status: 400 });
    if (!customerSelection || (customerSelection.type === "profile" && !customerSelection.profileId) || (customerSelection.type === "freetext" && !freeTextData?.customerName)) {
      return NextResponse.json({ error: "Customer is required" }, { status: 400 });
    }
    if (!orderData.paymentTermId) return NextResponse.json({ error: "Payment Term is required" }, { status: 400 });
    if (!orderData.currencyId) return NextResponse.json({ error: "Currency is required" }, { status: 400 });

    if (!items || items.length === 0) {
      return NextResponse.json({ error: "At least one order item is required" }, { status: 400 });
    }

    for (let i = 0; i < items.length; i++) {
      if (!items[i].partId) return NextResponse.json({ error: `Item ${i + 1}: Part No / Description is required` }, { status: 400 });
      if (!items[i].uomId) return NextResponse.json({ error: `Item ${i + 1}: UOM is required` }, { status: 400 });
    }

    // Clean up empty string IDs to null where applicable for relations
    const cleanId = (id: any) => (id === "" ? null : id);

    const status = orderData.status || "Draft";

    // The number is taken and the order written in one transaction: the
    // counter's row lock only holds for as long as the transaction does.
    const order = await prisma.$transaction(async (tx) => {
    const orderNo = await nextDocumentNo(tx as any, "SALES_ORDER", {
      isTaken: async (no) => (await tx.salesOrder.count({ where: { orderNo: no } })) > 0,
      sequence: requestedSequence(body),
    });

    let finalCustomerId = orderData.customerId;
    let finalContactPersonId = cleanId(orderData.contactPersonId);
    let finalDeliverToId = cleanId(orderData.deliverToId);
    let finalBillToId = cleanId(orderData.billToId);

    if (customerSelection) {
      if (customerSelection.type === "profile") {
        finalCustomerId = customerSelection.profileId;
      } else if (customerSelection.type === "freetext") {
        const freeTextData = customerSelection.freeTextPayload || customerSelection.freeTextData;
        
        // Find existing customer by name or create a new one
        let customer = await tx.customerProfile.findUnique({
          where: { customerName: freeTextData.customerName }
        });
        
        if (!customer) {
          const customerCode = await nextDocumentNo(tx as any, "CUSTOMER", {
            isTaken: async (no) => (await tx.customerProfile.count({ where: { customerCode: no } })) > 0,
          });
          customer = await tx.customerProfile.create({
            data: {
              customerCode,
              customerName: freeTextData.customerName,
              gstin: freeTextData.gstin || null,
            }
          });
        }
        finalCustomerId = customer.id;

        if (freeTextData.contactPerson) {
          const cp = await tx.customerContactPerson.create({
            data: {
              customerId: customer.id,
              contactPersonName: freeTextData.contactPerson,
              email: freeTextData.email || null,
              telNo: freeTextData.phone || null,
              isDefault: true
            }
          });
          finalContactPersonId = cp.id;
        }

        if (freeTextData.address) {
          const addr = await tx.customerAddress.create({
            data: {
              customerId: customer.id,
              address: freeTextData.address,
              isDefault: true
            }
          });
          finalDeliverToId = addr.id;
          finalBillToId = addr.id;
        }
      }
    }

    return tx.salesOrder.create({
      data: {
        ...orderData,
        customerId: finalCustomerId!,
        orderNo,
        revision: 0,
        status: status,
        date: new Date(orderData.date),
        orderType: orderData.orderType || "Direct",
        taxTypeId: cleanId(orderData.taxTypeId),
        contactPersonId: finalContactPersonId,
        deliverToId: finalDeliverToId,
        billToId: finalBillToId,
        customerPoRef: orderData.customerPoRef || null,
        projectCode: orderData.projectCode || null,
        otherPaymentDetail: orderData.otherPaymentDetail || null,
        refContract: orderData.refContract || null,
        fax: orderData.fax || null,
        tel: orderData.tel || null,
        email: orderData.email || null,
        remark: orderData.remark || null,
        uploadUrl: orderData.uploadUrl || null,
        items: {
          create: (items || []).map((item: any, i: number) => ({
            partId: item.partId,
            quantity: item.quantity || 0,
            unitPrice: item.unitPrice || 0,
            uomId: item.uomId,
            internalQuotationNo: item.internalQuotationNo || "N/A",
            vendorMaterialNo: item.vendorMaterialNo || null,
            materialSpecification: item.materialSpecification || null,
            estimateNo: item.estimateNo || null,
            remark: item.remark || null,
            uploadUrl: item.uploadUrl || null,
            batches: {
              create: (item.batches && item.batches.length > 0 ? item.batches : [{
                quantity: item.quantity,
                deliveryDate: item.deliveryDate || new Date(),
                noRoutingProcess: item.noRoutingProcess || false,
                remark: null,
                uploadUrl: null
              }]).map((b: any, bIndex: number) => {
                let woNo = null;
                if (status === "Confirmed") {
                  const itemNumber = String(i + 1).padStart(3, "0");
                  const batchNumber = String(bIndex + 1).padStart(2, "0");
                  const isSingleBatch = (item.batches || []).length <= 1;
                  woNo = isSingleBatch 
                    ? `WO-${orderNo}-${itemNumber}` 
                    : `WO-${orderNo}-${itemNumber}-${batchNumber}`;
                }
                return {
                  quantity: Number(b.quantity) || 0,
                  deliveryDate: new Date(b.deliveryDate),
                  noRoutingProcess: b.noRoutingProcess || false,
                  workOrderNo: woNo,
                  remark: b.remark || null,
                  uploadUrl: b.uploadUrl || null,
                };
              })
            }
          })),
        },
      },
      include: { items: true },
    });
    });

    // Do not automatically create Work Orders here.
    // The spec states: "On SO confirmation, a Work Order No is auto-generated per batch 
    // (but the WO must still be created in the Work Order module to start operations)."
    // The 'Outstanding Work' list depends on the Work Order *not* being created yet.

    return NextResponse.json(order, { status: 201 });
  } catch (error: any) {
    console.error("Sales Order POST Error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
