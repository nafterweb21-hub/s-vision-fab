import { prisma } from "@/lib/prisma";

/**
 * Part No of each work order, from the Sales Order line (batch) it was created from.
 * A WO normally sits on one SO line; if a revision left several, the latest live
 * revision wins. WOs without a linked part (or with a blank Part No) are absent.
 */
export async function getPartNosForWorkOrders(workOrderNos: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (workOrderNos.length === 0) return result;

  const batches = await prisma.salesOrderItemBatch.findMany({
    where: {
      workOrderNo: { in: workOrderNos },
      salesOrderItem: { salesOrder: { status: { not: "Void" } } },
    },
    select: {
      workOrderNo: true,
      salesOrderItem: {
        select: {
          part: { select: { partNo: true } },
          salesOrder: { select: { revision: true } },
        },
      },
    },
  });

  const best = new Map<string, number>();
  for (const b of batches) {
    const wo = b.workOrderNo?.trim();
    const partNo = b.salesOrderItem.part?.partNo?.trim();
    if (!wo || !partNo) continue;
    const rev = b.salesOrderItem.salesOrder.revision;
    if ((best.get(wo) ?? -1) < rev) {
      best.set(wo, rev);
      result.set(wo, partNo);
    }
  }
  return result;
}

export async function getPartNoForWorkOrder(workOrderNo: string): Promise<string | null> {
  return (await getPartNosForWorkOrders([workOrderNo])).get(workOrderNo) ?? null;
}
