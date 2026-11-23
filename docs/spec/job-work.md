# Job Work (customer-supplied material)

> Added 2026-11-20. Not in the source PDF — built from assumed requirements; confirm with the client.

The client takes in job work: customers send their own parts for painting, welding, machining, etc.
That material is **customer-owned**. It is tracked in its own ledger and **never** enters company stock
(`stock-balance.ts`), is never valued, and cannot be issued through Material Consumption.
Consumables the company uses on the job (paint, wire) still go through Material Consumption against the Work Order.

Code: `src/lib/job-work.ts` · API `/api/inventory/job-work-{inward,return}` · pages `/dashboard/inventory/job-work-{inward,return}` · prints `/print/job-work-{inward,return}/[id]`.

## Job Work Inward (JWI, e.g. `JWI2600001`)
Module `JOB_WORK_INWARD`. Records material received from a customer.

| Field | Rule |
|---|---|
| Date, Customer, Received By | Mandatory |
| Work Order | Optional; must belong to the same customer (may be linked before the job opens) |
| Customer DC / Challan No + Date, Vehicle No, Remark | Optional |
| Lines | Part No (optional), Description (mandatory, free text — customer parts are not in the material master), Qty > 0, UOM, Condition/Remark |

Printout: **Job Work Material Receipt** (acknowledgement for the customer's driver).

## Job Work Return (JWR, e.g. `JWR2600001`)
Module `JOB_WORK_RETURN`. Each line draws down one inward line of the **same customer**, from a **Submitted** inward.

Return type per line: **Processed** (job done) · **Rejected** (sent back as NG) · **Unprocessed** (returned without work) ·
**Scrapped** (closes the balance with nothing leaving — damaged/consumed in process, with customer agreement).
Optional DO No (the delivery order the processed goods went out on), Vehicle No.

Printout: **Job Work Return Challan** — "material belongs to the customer, received for job work only, not for sale".

## Balance
`pending(inward line) = received − Σ quantity on Submitted return lines` (all return types).
Inward list tiles: Draft · Pending return · Fully returned · Void. A submitted inward shows a per-line ledger
(Received / Processed / Rejected / Unprocessed / Scrapped / Pending).

## Status rules (void-only, no DELETE)
- Draft → editable, holds nothing. Submitted → frozen (lines cannot change because return lines reference them); only Void.
- Submitting a return refuses any line beyond its pending balance (summed across lines of the same inward line).
- Voiding a return puts its quantity back into pending.
- An inward cannot be voided while a non-void return references it.

## Open questions for the client
- GST job-work compliance (ITC-04, return within 1 yr / 3 yrs for capital goods) — currently no due-date tracking.
- Should the Delivery Order create the return automatically instead of a separate JWR?
- Is a per-customer pending-material report needed beyond the inward list?
