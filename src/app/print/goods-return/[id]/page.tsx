import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import PurchaseDocPrint, {
  fmtDate,
  fmtMoney,
  fmtQty,
  itemDescription,
  totalsByUom,
} from "@/app/print/PurchaseDocPrint";

export const dynamic = "force-dynamic";

export default async function PrintGoodsReturnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rtn = await prisma.goodsReturn.findUnique({
    where: { id },
    include: {
      supplier: true,
      creator: true,
      currency: true,
      taxType: true,
      purchaseOrder: true,
      goodsReceive: true,
      items: {
        include: { goodsReceiveItem: { include: { purchaseOrderItem: { include: { poUom: true } } } } },
        orderBy: { goodsReceiveItem: { purchaseOrderItem: { sortOrder: "asc" } } },
      },
    },
  });
  if (!rtn) notFound();

  const currency = rtn.currency?.code ?? "";
  const lines = rtn.items.map((it) => {
    const poi = it.goodsReceiveItem.purchaseOrderItem;
    return {
      poi,
      qty: Number(it.returnQty),
      uom: poi.poUom?.uomName ?? "",
      amount: Number(it.amount),
      remark: it.remark,
    };
  });
  const totalAmount = lines.reduce((s, l) => s + l.amount, 0);
  const taxRate = Number(rtn.taxRate) || 0;
  const taxLabel = rtn.taxType ? `${rtn.taxType.taxType} (${taxRate}%)` : taxRate ? `${taxRate}%` : "";

  return (
    <PurchaseDocPrint
      doc="goods-return"
      id={id}
      toolbarLabel="Print Return"
      title="GOODS RETURN NOTE"
      subtitle="Material returned to supplier"
      isVoid={rtn.status === "Void"}
      supplierId={rtn.supplierId}
      supplierName={rtn.supplier.supplierName}
      info={[
        ["Return No.", rtn.rtnNo],
        ["Date", fmtDate(rtn.rtnDate)],
        ["PO No.", rtn.purchaseOrder?.poNo],
        ["GR No.", rtn.goodsReceive?.grNo],
        ["Tax", taxLabel],
        ["Issued By", rtn.creator?.name],
      ]}
      columns={[
        { label: "#", width: "5%" },
        { label: "Description", width: "35%", align: "left" },
        { label: "Return Qty", width: "10%", align: "right" },
        { label: "UOM", width: "8%" },
        { label: "Unit Price", width: "11%", align: "right" },
        { label: `Amount${currency ? ` (${currency})` : ""}`, width: "13%", align: "right" },
        { label: "Reason / Remark", width: "18%", align: "left" },
      ]}
      rows={lines.map(({ poi, qty, uom, amount, remark }, i) => [
        i + 1,
        itemDescription(poi),
        fmtQty(qty),
        uom || "—",
        fmtMoney(Number(poi.unitPrice)),
        fmtMoney(amount),
        remark || "",
      ])}
      totalRows={[
        { label: "Total Returned", value: totalsByUom(lines), labelSpan: 2 },
        { label: "Total Amount", value: `${currency} ${fmtMoney(totalAmount)}`.trim(), labelSpan: 5 },
      ]}
      remark={rtn.remark}
      leftSignature="Received by Supplier"
    />
  );
}
