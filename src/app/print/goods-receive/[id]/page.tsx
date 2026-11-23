import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import PurchaseDocPrint, { fmtDate, fmtQty, itemDescription, totalsByUom } from "@/app/print/PurchaseDocPrint";

export const dynamic = "force-dynamic";

export default async function PrintGoodsReceivePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gr = await prisma.goodsReceive.findUnique({
    where: { id },
    include: {
      supplier: true,
      creator: true,
      purchaseOrder: true,
      items: {
        include: { purchaseOrderItem: { include: { poUom: true } } },
        orderBy: { purchaseOrderItem: { sortOrder: "asc" } },
      },
    },
  });
  if (!gr) notFound();

  const lines = gr.items.map((it) => {
    const poi = it.purchaseOrderItem;
    return { poi, qty: Number(it.receiveQty), uom: poi.poUom?.uomName ?? "" };
  });

  return (
    <PurchaseDocPrint
      doc="goods-receive"
      id={id}
      toolbarLabel="Print GRN"
      title="GOODS RECEIVED NOTE"
      subtitle="Material received against Purchase Order"
      isVoid={gr.status === "Void"}
      supplierId={gr.supplierId}
      supplierName={gr.supplier.supplierName}
      info={[
        ["GR No.", gr.grNo],
        ["Date", fmtDate(gr.date)],
        ["PO No.", gr.purchaseOrder?.poNo],
        ["DO No. / Date", [gr.doNo, fmtDate(gr.doDate)].filter(Boolean).join(" / ")],
        ["Invoice No. / Date", [gr.invoiceNo, fmtDate(gr.invoiceDate)].filter(Boolean).join(" / ")],
        ["Received By", gr.creator?.name],
      ]}
      columns={[
        { label: "#", width: "5%" },
        { label: "Description", width: "37%", align: "left" },
        { label: "Supplier Mat. No", width: "13%" },
        { label: "PO Qty", width: "10%", align: "right" },
        { label: "Received Qty", width: "11%", align: "right" },
        { label: "UOM", width: "8%" },
        { label: "Remark", width: "16%", align: "left" },
      ]}
      rows={lines.map(({ poi, qty, uom }, i) => [
        i + 1,
        itemDescription(poi),
        poi.supplierMaterialNo || "—",
        fmtQty(Number(poi.quantity)),
        fmtQty(qty),
        uom || "—",
        poi.remark || "",
      ])}
      totalRows={[{ label: "Total Received", value: totalsByUom(lines), labelSpan: 4 }]}
      remark={gr.remark}
      leftSignature="Received & Checked By"
    />
  );
}
