import type { Prisma } from "@/generated/prisma";
import type { prisma } from "@/lib/prisma";

// Spec (docs/spec/subcon.md, PO-Subcon): "A routing process can only start once
// all PO-Subcon quantity for that routing process is fully received (via SRT)."
//
// Ordered  = Σ quantity on PO-Subcon lines pointing at the routing process, on
//            every live PO (revisions move their SRFs onto the new revision, so
//            Old Version lines are left out, as are Void / Rejected POs).
// Returned = Σ Submitted SRT returnedQty on those lines' non-Void SRFs, capped
//            per line at the line quantity so one line can't cover another.

type Db = Prisma.TransactionClient | typeof prisma;

const INACTIVE_PO_STATUSES = ["Void", "Old Version", "Rejected"];

export interface SubconReceipt {
  /** 0 when the routing process is not outsourced on any live PO-Subcon. */
  ordered: number;
  returned: number;
  fullyReceived: boolean;
}

export async function subconReceipt(db: Db, routingProcessId: string): Promise<SubconReceipt> {
  const lines = await db.purchaseOrderItem.findMany({
    where: {
      woRoutingProcessId: routingProcessId,
      purchaseOrder: { type: "SUBCON", status: { notIn: INACTIVE_PO_STATUSES } },
    },
    select: {
      quantity: true,
      subconRequestForms: {
        where: { status: { not: "Void" } },
        select: {
          subconReturnTrackings: {
            where: { status: "Submitted" },
            select: { returnedQty: true },
          },
        },
      },
    },
  });

  let ordered = 0;
  let returned = 0;
  for (const line of lines) {
    const lineQty = Number(line.quantity);
    let lineReturned = 0;
    for (const srf of line.subconRequestForms) {
      for (const srt of srf.subconReturnTrackings) lineReturned += Number(srt.returnedQty);
    }
    ordered += lineQty;
    returned += Math.min(lineReturned, lineQty);
  }
  return { ordered, returned, fullyReceived: ordered > 0 && returned >= ordered };
}

/** Re-derives and stores RoutingProcess.fullyReceived for the routing process behind an SRF. */
export async function recomputeRoutingSubconReceivedForSrf(
  tx: Prisma.TransactionClient,
  subconRequestFormId: string,
) {
  const srf = await tx.subconRequestForm.findUnique({
    where: { id: subconRequestFormId },
    select: { purchaseOrderItem: { select: { woRoutingProcessId: true } } },
  });
  const routingProcessId = srf?.purchaseOrderItem?.woRoutingProcessId;
  if (!routingProcessId) return; // PO-Subcon without a WO

  const { fullyReceived } = await subconReceipt(tx, routingProcessId);
  await tx.routingProcess.update({ where: { id: routingProcessId }, data: { fullyReceived } });
}
