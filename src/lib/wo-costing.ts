import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma";

/**
 * Work order costing, shared by the WO Costing Report and Cost Monitoring so both always
 * show the same figures. Everything is returned in local (base) currency:
 *  - Sales      = WO amount (sales-order currency) × the sales order's exchange rate
 *  - Manpower   = timesheet minutes × the routing process's cost per minute
 *  - Purchasing = committed MATERIAL POs, line amounts before tax × PO exchange rate
 *  - Subcon     = committed SUBCON POs, same basis
 */

/** POs whose value is a committed cost on the work order. */
export const COMMITTED_PO_STATUSES = new Set(["Approved", "Issued"]);
/** POs on their way to approval: reported as pending, not counted in cost. */
export const PENDING_PO_STATUSES = new Set([
  "Draft",
  "Pending For Approval",
  "Pending First Tier Approval",
  "Pending Second Tier Approval",
]);

export type WoCostingRow = {
  workOrderNo: string;
  date: string;
  status: string;
  customerName: string;
  projectCode: string;
  customerRef: string;
  jobDescription: string;
  internalQuotationNo: string;
  deliveryDate: string | null;
  uom: string;
  qty: number;
  /** Sales-order currency. Empty when the WO has no linked sales order. */
  currency: string;
  exchangeRate: number;
  /** Unit price in sales-order currency. */
  unitPrice: number;
  /** WO amount in sales-order currency. */
  amount: number;
  manHours: number;
  /** All below in local currency. */
  salesAmt: number;
  manpowerCost: number;
  purchasingCost: number;
  subconCost: number;
  totalCost: number;
  marginAmt: number;
  /** Null when there are no sales. */
  marginPct: number | null;
  /** Draft / pending-approval PO value, not included in costs. */
  pendingPoCost: number;
};

export type WoCostingFilter = {
  workOrderNo?: string;
  customer?: string;
  projectCode?: string;
  customerRef?: string;
  jobDescription?: string;
  dateFrom?: string;
  dateTo?: string;
  /** Exact status; omit for all non-void. */
  status?: string;
};

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const contains = (v: string) => ({ contains: v, mode: "insensitive" as const });

export async function getWoCosting(filter: WoCostingFilter = {}): Promise<WoCostingRow[]> {
  const where: Prisma.WorkOrderWhereInput = {
    status: filter.status ? filter.status : { not: "Void" },
  };
  if (filter.workOrderNo) where.workOrderNo = contains(filter.workOrderNo);
  if (filter.customer) where.customer = { customerName: contains(filter.customer) };
  if (filter.projectCode) where.projectCode = contains(filter.projectCode);
  if (filter.customerRef) where.customerPoRef = contains(filter.customerRef);
  if (filter.jobDescription) where.jobDescription = contains(filter.jobDescription);
  if (filter.dateFrom || filter.dateTo) {
    const date: Prisma.DateTimeFilter = {};
    if (filter.dateFrom) date.gte = new Date(filter.dateFrom);
    if (filter.dateTo) {
      const to = new Date(filter.dateTo);
      to.setHours(23, 59, 59, 999);
      date.lte = to;
    }
    where.date = date;
  }

  const workOrders = await prisma.workOrder.findMany({
    where,
    include: {
      customer: { select: { customerName: true } },
      inProcesses: {
        select: {
          routingProcesses: {
            select: {
              routingProcess: { select: { costPerMinute: true } },
              productionTimesheets: { select: { totalMinutes: true } },
            },
          },
        },
      },
      purchaseOrders: {
        select: { status: true, type: true, exchangeRate: true, items: { select: { amount: true } } },
      },
    },
    orderBy: { workOrderNo: "asc" },
  });

  // Sales-order context (currency, rate, unit price) via the batch that allocated the WO number.
  const woNos = workOrders.map((w) => w.workOrderNo);
  const batches = woNos.length
    ? await prisma.salesOrderItemBatch.findMany({
        where: { workOrderNo: { in: woNos } },
        select: {
          workOrderNo: true,
          salesOrderItem: {
            select: {
              unitPrice: true,
              salesOrder: { select: { exchangeRate: true, currency: { select: { code: true } } } },
            },
          },
        },
      })
    : [];
  const soByWo = new Map(batches.map((b) => [b.workOrderNo!, b.salesOrderItem]));

  return workOrders.map((wo) => {
    let minutes = 0;
    let manpowerCost = 0;
    for (const ip of wo.inProcesses) {
      for (const rp of ip.routingProcesses) {
        const perMin = num(rp.routingProcess?.costPerMinute);
        for (const ts of rp.productionTimesheets) {
          const m = num(ts.totalMinutes);
          minutes += m;
          manpowerCost += m * perMin;
        }
      }
    }

    // Superseded revisions ("Old Version"), Rejected and Void POs are ignored entirely.
    let purchasingCost = 0;
    let subconCost = 0;
    let pendingPoCost = 0;
    for (const po of wo.purchaseOrders) {
      const value = po.items.reduce((s, i) => s + num(i.amount), 0) * (num(po.exchangeRate) || 1);
      if (COMMITTED_PO_STATUSES.has(po.status)) {
        if (po.type === "SUBCON") subconCost += value;
        else purchasingCost += value;
      } else if (PENDING_PO_STATUSES.has(po.status)) {
        pendingPoCost += value;
      }
    }

    const so = soByWo.get(wo.workOrderNo);
    const qty = num(wo.quantity);
    const unitPrice = so ? num(so.unitPrice) : qty ? num(wo.amount) / qty : 0;
    const amount = wo.amount != null ? num(wo.amount) : unitPrice * qty;
    const exchangeRate = so ? num(so.salesOrder.exchangeRate) || 1 : 1;
    const salesAmt = amount * exchangeRate;

    const totalCost = manpowerCost + purchasingCost + subconCost;
    const marginAmt = salesAmt - totalCost;

    return {
      workOrderNo: wo.workOrderNo,
      date: wo.date.toISOString(),
      status: wo.status,
      customerName: wo.customer?.customerName ?? "",
      projectCode: wo.projectCode ?? "",
      customerRef: wo.customerPoRef ?? "",
      jobDescription: wo.jobDescription ?? "",
      internalQuotationNo: wo.internalQuotationNo ?? "",
      deliveryDate: wo.deliveryDate ? wo.deliveryDate.toISOString() : null,
      uom: wo.uom ?? "",
      qty,
      currency: so?.salesOrder.currency.code ?? "",
      exchangeRate,
      unitPrice,
      amount,
      manHours: minutes / 60,
      salesAmt,
      manpowerCost,
      purchasingCost,
      subconCost,
      totalCost,
      marginAmt,
      marginPct: salesAmt > 0 ? (marginAmt / salesAmt) * 100 : null,
      pendingPoCost,
    };
  });
}

/** Local currency code (the default Currency) and the active company's name, for report headers. */
export async function getReportContext(): Promise<{ companyName: string; localCurrency: string }> {
  const [company, currency] = await Promise.all([
    prisma.companyProfile.findFirst({ where: { status: "Active" }, select: { companyName: true } }),
    prisma.currency.findFirst({ where: { isDefault: true }, select: { code: true } }),
  ]);
  return { companyName: company?.companyName ?? "", localCurrency: currency?.code ?? "INR" };
}
