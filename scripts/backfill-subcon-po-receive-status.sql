-- Recomputes every PO-Subcon's Receive Status from its Subcon Return Trackings.
-- Same rules as recomputePoReceiveStatus() in src/lib/po-receive-status.ts:
--
--   per line (quantity > 0): received = Σ Submitted SRT returnedQty on the line's non-Void SRFs
--   nothing received        -> 'Not Received' if the PO is Issued, else 'NA'
--   every line fully back   -> 'Fully Received'
--   otherwise               -> 'Partially Received'
--
-- Idempotent: only rows whose stored status differs are updated; each change is printed.
-- Run on the VPS via: RUN_BACKFILL_SUBCON=1 ./deploy_lightsail.sh

WITH line AS (
  SELECT poi."purchaseOrderId" AS po_id,
         poi.quantity          AS ordered,
         COALESCE((
           SELECT SUM(srt."returnedQty")
           FROM "SubconRequestForm" srf
           JOIN "SubconReturnTracking" srt
             ON srt."subconRequestFormId" = srf.id AND srt.status = 'Submitted'
           WHERE srf."purchaseOrderItemId" = poi.id AND srf.status <> 'Void'
         ), 0) AS received
  FROM "PurchaseOrderItem" poi
  WHERE poi.quantity > 0
),
agg AS (
  SELECT po.id,
         po.status,
         bool_or(l.received > 0.005)               AS any_received,
         bool_and(l.received >= l.ordered - 0.005) AS all_full
  FROM "PurchaseOrder" po
  LEFT JOIN line l ON l.po_id = po.id
  WHERE po.type = 'SUBCON'
  GROUP BY po.id, po.status
),
want AS (
  SELECT id,
         CASE
           WHEN NOT COALESCE(any_received, false)
             THEN CASE WHEN status = 'Issued' THEN 'Not Received' ELSE 'NA' END
           WHEN all_full THEN 'Fully Received'
           ELSE 'Partially Received'
         END AS new_status
  FROM agg
),
changed AS (
  SELECT po.id, po."poNo", po.revision, po."receiveStatus" AS old_status, w.new_status
  FROM "PurchaseOrder" po
  JOIN want w ON w.id = po.id
  WHERE po."receiveStatus" IS DISTINCT FROM w.new_status
)
UPDATE "PurchaseOrder" po
SET "receiveStatus" = c.new_status
FROM changed c
WHERE po.id = c.id
RETURNING c."poNo", c.revision, c.old_status, c.new_status;
