import { prisma } from "@/lib/prisma";
import { nextDocumentNo, requestedSequence } from "@/lib/document-numbering";

/**
 * Job Work — customer-owned material that comes in for a service (painting,
 * welding, machining…) and goes back out.
 *
 *   Job Work Inward (JWI)  customer material received
 *   Job Work Return (JWR)  material sent back, line by line against an inward
 *
 *   balance(inward line) = received − Σ submitted return lines
 *
 * This is a ledger of its own. Customer material is never company stock, so
 * nothing here feeds `stock-balance.ts`, carries a cost, or can be issued via
 * Material Consumption.
 *
 * Both documents follow the spec's void-only rule: Draft is editable, Submitted
 * is frozen (it may only be voided), Void is the audit record of a reversal.
 * Submitted lines are frozen because return lines point at inward line ids —
 * replacing them would orphan the returns.
 */
export const JOB_WORK_STATUSES = ["Draft", "Submitted", "Void"] as const;
export type JobWorkStatus = (typeof JOB_WORK_STATUSES)[number];

/** Scrapped closes the balance without anything physically leaving. */
export const RETURN_TYPES = ["Processed", "Rejected", "Unprocessed", "Scrapped"] as const;
export type ReturnType = (typeof RETURN_TYPES)[number];

const ci = "insensitive" as const;
const num = (v: unknown) => Number(v ?? 0);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
const text = (v: unknown) => (typeof v === "string" ? v.trim() || null : null);

// ───────────────────────────── Inward ─────────────────────────────────────

export interface InwardItemInput {
  partNo?: string | null;
  description: string;
  uomId: string;
  quantity: number | string;
  remark?: string | null;
  sortOrder?: number;
}

export interface InwardInput {
  date: string | Date;
  customerId: string;
  workOrderNo?: string | null;
  customerDcNo?: string | null;
  customerDcDate?: string | Date | null;
  vehicleNo?: string | null;
  receivedById: string;
  remark?: string | null;
  items: InwardItemInput[];
}

export interface InwardItem {
  id: string;
  partNo: string | null;
  description: string;
  uomId: string;
  uomName: string;
  quantity: number;
  /** Per return type, from Submitted returns only. */
  processedQty: number;
  rejectedQty: number;
  unprocessedQty: number;
  scrappedQty: number;
  returnedQty: number;
  balanceQty: number;
  remark: string | null;
  sortOrder: number;
}

export interface Inward {
  id: string;
  jwiNo: string;
  date: string;
  customerId: string;
  customerName: string;
  workOrderNo: string | null;
  customerDcNo: string | null;
  customerDcDate: string | null;
  vehicleNo: string | null;
  receivedById: string;
  receivedByName: string;
  remark: string | null;
  status: JobWorkStatus;
  totalQty: number;
  returnedQty: number;
  balanceQty: number;
  /** True once any Submitted return draws on this inward. */
  hasReturns: boolean;
  items: InwardItem[];
  createdAt: string;
  updatedAt: string;
}

const INWARD_INCLUDE = {
  customer: { select: { customerName: true } },
  receivedBy: { select: { name: true, code: true } },
  items: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      uom: { select: { uomName: true } },
      returnItems: {
        where: { jobWorkReturn: { status: "Submitted" } },
        select: { quantity: true, returnType: true },
      },
    },
  },
} as const;

function toInward(row: any): Inward {
  const items: InwardItem[] = row.items.map((i: any) => {
    const by: Record<string, number> = {};
    for (const r of i.returnItems ?? []) by[r.returnType] = (by[r.returnType] ?? 0) + num(r.quantity);
    const quantity = num(i.quantity);
    const returnedQty = Object.values(by).reduce((a, b) => a + b, 0);
    return {
      id: i.id,
      partNo: i.partNo,
      description: i.description,
      uomId: i.uomId,
      uomName: i.uom?.uomName ?? "",
      quantity,
      processedQty: by.Processed ?? 0,
      rejectedQty: by.Rejected ?? 0,
      unprocessedQty: by.Unprocessed ?? 0,
      scrappedQty: by.Scrapped ?? 0,
      returnedQty,
      balanceQty: quantity - returnedQty,
      remark: i.remark,
      sortOrder: i.sortOrder,
    };
  });
  const sum = (k: keyof InwardItem) => items.reduce((a, i) => a + (i[k] as number), 0);

  return {
    id: row.id,
    jwiNo: row.jwiNo,
    date: row.date.toISOString(),
    customerId: row.customerId,
    customerName: row.customer?.customerName ?? "",
    workOrderNo: row.workOrderNo,
    customerDcNo: row.customerDcNo,
    customerDcDate: iso(row.customerDcDate),
    vehicleNo: row.vehicleNo,
    receivedById: row.receivedById,
    receivedByName: row.receivedBy ? `${row.receivedBy.name} (${row.receivedBy.code})` : "",
    remark: row.remark,
    status: row.status,
    totalQty: sum("quantity"),
    returnedQty: sum("returnedQty"),
    balanceQty: sum("balanceQty"),
    hasReturns: items.some((i) => i.returnedQty > 0),
    items,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function sanitizeInward(data: InwardInput) {
  if (!data.customerId) throw new Error("Customer is required");
  if (!data.receivedById) throw new Error("Received By is required");
  if (!data.date) throw new Error("Date is required");

  const items = (data.items ?? []).filter((i) => text(i.description) || text(i.partNo));
  if (items.length === 0) throw new Error("At least one item is required");
  for (const item of items) {
    if (!text(item.description)) throw new Error("Every line needs a description");
    if (!item.uomId) throw new Error("Every line needs a UOM");
    if (!(Number(item.quantity) > 0)) throw new Error("Quantity must be greater than zero");
  }

  return {
    date: new Date(data.date),
    customerId: data.customerId,
    workOrderNo: text(data.workOrderNo),
    customerDcNo: text(data.customerDcNo),
    customerDcDate: data.customerDcDate ? new Date(data.customerDcDate) : null,
    vehicleNo: text(data.vehicleNo),
    receivedById: data.receivedById,
    remark: text(data.remark),
    items: items.map((item, index) => ({
      partNo: text(item.partNo),
      description: text(item.description)!,
      uomId: item.uomId,
      quantity: Number(item.quantity),
      remark: text(item.remark),
      sortOrder: item.sortOrder ?? index,
    })),
  };
}

/** A linked work order must belong to the same customer as the inward. */
async function assertWorkOrderMatches(tx: any, workOrderNo: string | null, customerId: string) {
  if (!workOrderNo) return;
  const wo = await tx.workOrder.findUnique({ where: { workOrderNo }, select: { customerId: true } });
  if (!wo) throw new Error(`Work order ${workOrderNo} not found`);
  if (wo.customerId !== customerId) throw new Error("The work order belongs to a different customer");
}

export async function getInwards(search = "", status = "", customerId = ""): Promise<Inward[]> {
  const rows = await prisma.jobWorkInward.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(customerId ? { customerId } : {}),
      ...(search
        ? {
            OR: [
              { jwiNo: { contains: search, mode: ci } },
              { workOrderNo: { contains: search, mode: ci } },
              { customerDcNo: { contains: search, mode: ci } },
              { remark: { contains: search, mode: ci } },
              { customer: { customerName: { contains: search, mode: ci } } },
            ],
          }
        : {}),
    },
    include: INWARD_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toInward);
}

export async function getInward(id: string): Promise<Inward> {
  const row = await prisma.jobWorkInward.findUnique({ where: { id }, include: INWARD_INCLUDE });
  if (!row) throw new Error("Job work inward not found");
  return toInward(row);
}

export async function createInward(data: InwardInput, submit = false): Promise<Inward> {
  const clean = sanitizeInward(data);
  const { items, ...header } = clean;

  const id = await prisma.$transaction(async (tx) => {
    await assertWorkOrderMatches(tx, header.workOrderNo, header.customerId);
    const doc = await tx.jobWorkInward.create({
      data: {
        ...header,
        jwiNo: await nextDocumentNo(tx, "JOB_WORK_INWARD", {
          isTaken: async (no) => (await tx.jobWorkInward.count({ where: { jwiNo: no } })) > 0,
          sequence: requestedSequence(data),
        }),
        status: submit ? "Submitted" : "Draft",
      },
      select: { id: true },
    });
    await tx.jobWorkInwardItem.createMany({ data: items.map((i) => ({ ...i, inwardId: doc.id })) });
    return doc.id;
  });

  return getInward(id);
}

/** Only a Draft is editable — see the module note on frozen lines. */
export async function updateInward(id: string, data: InwardInput): Promise<Inward> {
  const clean = sanitizeInward(data);
  const { items, ...header } = clean;

  await prisma.$transaction(async (tx) => {
    const current = await tx.jobWorkInward.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw new Error("Job work inward not found");
    if (current.status !== "Draft") {
      throw new Error(`A ${current.status.toLowerCase()} inward cannot be edited. Void it and raise a new one.`);
    }
    await assertWorkOrderMatches(tx, header.workOrderNo, header.customerId);

    await tx.jobWorkInwardItem.deleteMany({ where: { inwardId: id } });
    await tx.jobWorkInwardItem.createMany({ data: items.map((i) => ({ ...i, inwardId: id })) });
    await tx.jobWorkInward.update({ where: { id }, data: header, select: { id: true } });
  });

  return getInward(id);
}

export async function submitInward(id: string): Promise<Inward> {
  const current = await prisma.jobWorkInward.findUnique({
    where: { id },
    select: { status: true, _count: { select: { items: true } } },
  });
  if (!current) throw new Error("Job work inward not found");
  if (current.status !== "Draft") throw new Error(`This inward is already ${current.status}`);
  if (current._count.items === 0) throw new Error("Cannot submit an inward with no items");

  await prisma.jobWorkInward.update({ where: { id }, data: { status: "Submitted" }, select: { id: true } });
  return getInward(id);
}

/** Refused while any Submitted return still draws on it — void those first. */
export async function voidInward(id: string): Promise<Inward> {
  const current = await prisma.jobWorkInward.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new Error("Job work inward not found");
  if (current.status === "Void") throw new Error("This inward is already void");

  const blocking = await prisma.jobWorkReturn.findMany({
    where: { status: { not: "Void" }, items: { some: { inwardItem: { inwardId: id } } } },
    select: { jwrNo: true },
  });
  if (blocking.length > 0) {
    throw new Error(`Void the returns against this inward first: ${blocking.map((b) => b.jwrNo).join(", ")}`);
  }

  await prisma.jobWorkInward.update({ where: { id }, data: { status: "Void" }, select: { id: true } });
  return getInward(id);
}

// ───────────────────────────── Return ─────────────────────────────────────

export interface ReturnItemInput {
  inwardItemId: string;
  quantity: number | string;
  returnType: ReturnType | string;
  remark?: string | null;
  sortOrder?: number;
}

export interface ReturnInput {
  date: string | Date;
  customerId: string;
  deliveryOrderNo?: string | null;
  vehicleNo?: string | null;
  issuedById: string;
  remark?: string | null;
  items: ReturnItemInput[];
}

export interface ReturnItem {
  id: string;
  inwardItemId: string;
  jwiNo: string;
  partNo: string | null;
  description: string;
  uomName: string;
  quantity: number;
  returnType: ReturnType;
  remark: string | null;
  sortOrder: number;
}

export interface Return {
  id: string;
  jwrNo: string;
  date: string;
  customerId: string;
  customerName: string;
  deliveryOrderNo: string | null;
  vehicleNo: string | null;
  issuedById: string;
  issuedByName: string;
  remark: string | null;
  status: JobWorkStatus;
  totalQty: number;
  items: ReturnItem[];
  createdAt: string;
  updatedAt: string;
}

const RETURN_INCLUDE = {
  customer: { select: { customerName: true } },
  issuedBy: { select: { name: true, code: true } },
  items: {
    orderBy: { sortOrder: "asc" as const },
    include: {
      inwardItem: {
        select: {
          partNo: true,
          description: true,
          uom: { select: { uomName: true } },
          inward: { select: { jwiNo: true } },
        },
      },
    },
  },
} as const;

function toReturn(row: any): Return {
  const items: ReturnItem[] = row.items.map((i: any) => ({
    id: i.id,
    inwardItemId: i.inwardItemId,
    jwiNo: i.inwardItem?.inward?.jwiNo ?? "",
    partNo: i.inwardItem?.partNo ?? null,
    description: i.inwardItem?.description ?? "",
    uomName: i.inwardItem?.uom?.uomName ?? "",
    quantity: num(i.quantity),
    returnType: i.returnType,
    remark: i.remark,
    sortOrder: i.sortOrder,
  }));
  return {
    id: row.id,
    jwrNo: row.jwrNo,
    date: row.date.toISOString(),
    customerId: row.customerId,
    customerName: row.customer?.customerName ?? "",
    deliveryOrderNo: row.deliveryOrderNo,
    vehicleNo: row.vehicleNo,
    issuedById: row.issuedById,
    issuedByName: row.issuedBy ? `${row.issuedBy.name} (${row.issuedBy.code})` : "",
    remark: row.remark,
    status: row.status,
    totalQty: items.reduce((a, i) => a + i.quantity, 0),
    items,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function sanitizeReturn(data: ReturnInput) {
  if (!data.customerId) throw new Error("Customer is required");
  if (!data.issuedById) throw new Error("Issued By is required");
  if (!data.date) throw new Error("Date is required");

  const items = (data.items ?? []).filter((i) => i.inwardItemId);
  if (items.length === 0) throw new Error("At least one item is required");
  for (const item of items) {
    if (!(Number(item.quantity) > 0)) throw new Error("Quantity must be greater than zero");
    if (!RETURN_TYPES.includes(item.returnType as ReturnType)) {
      throw new Error(`Return type must be one of ${RETURN_TYPES.join(", ")}`);
    }
  }

  return {
    date: new Date(data.date),
    customerId: data.customerId,
    deliveryOrderNo: text(data.deliveryOrderNo),
    vehicleNo: text(data.vehicleNo),
    issuedById: data.issuedById,
    remark: text(data.remark),
    items: items.map((item, index) => ({
      inwardItemId: item.inwardItemId,
      quantity: Number(item.quantity),
      returnType: item.returnType as ReturnType,
      remark: text(item.remark),
      sortOrder: item.sortOrder ?? index,
    })),
  };
}

/**
 * Every line must draw on a Submitted inward of the same customer, and no
 * inward line may be returned beyond what is still pending. Lines are summed
 * per inward line first, so splitting one quantity across Processed and
 * Rejected cannot slip past the limit.
 *
 * Only Submitted returns count against the balance, so a Draft being submitted
 * never counts against itself. Same READ COMMITTED caveat as consumption: two
 * concurrent submits for one line are not serialised.
 */
async function assertReturnable(
  tx: any,
  customerId: string,
  items: { inwardItemId: string; quantity: number }[],
) {
  const wanted = new Map<string, number>();
  for (const i of items) wanted.set(i.inwardItemId, (wanted.get(i.inwardItemId) ?? 0) + i.quantity);

  const lines = await tx.jobWorkInwardItem.findMany({
    where: { id: { in: [...wanted.keys()] } },
    select: {
      id: true,
      quantity: true,
      description: true,
      partNo: true,
      inward: { select: { jwiNo: true, status: true, customerId: true } },
      returnItems: {
        where: { jobWorkReturn: { status: "Submitted" } },
        select: { quantity: true },
      },
    },
  });
  if (lines.length !== wanted.size) throw new Error("One or more inward lines no longer exist");

  const problems: string[] = [];
  for (const line of lines) {
    const label = `${line.inward.jwiNo} · ${line.partNo || line.description}`;
    if (line.inward.status !== "Submitted") {
      problems.push(`${label} is ${line.inward.status.toLowerCase()}`);
      continue;
    }
    if (line.inward.customerId !== customerId) {
      problems.push(`${label} belongs to a different customer`);
      continue;
    }
    const returned = line.returnItems.reduce((a: number, r: any) => a + num(r.quantity), 0);
    const balance = num(line.quantity) - returned;
    const qty = wanted.get(line.id)!;
    if (qty > balance + 1e-9) problems.push(`${label} (pending ${balance}, returning ${qty})`);
  }
  if (problems.length > 0) throw new Error(`Cannot return: ${problems.join("; ")}`);
}

export async function getReturns(search = "", status = ""): Promise<Return[]> {
  const rows = await prisma.jobWorkReturn.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { jwrNo: { contains: search, mode: ci } },
              { deliveryOrderNo: { contains: search, mode: ci } },
              { remark: { contains: search, mode: ci } },
              { customer: { customerName: { contains: search, mode: ci } } },
            ],
          }
        : {}),
    },
    include: RETURN_INCLUDE,
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toReturn);
}

export async function getReturn(id: string): Promise<Return> {
  const row = await prisma.jobWorkReturn.findUnique({ where: { id }, include: RETURN_INCLUDE });
  if (!row) throw new Error("Job work return not found");
  return toReturn(row);
}

export async function createReturn(data: ReturnInput, submit = false): Promise<Return> {
  const clean = sanitizeReturn(data);
  const { items, ...header } = clean;

  const id = await prisma.$transaction(async (tx) => {
    // A Draft may be saved against lines that are short — it holds nothing yet —
    // but it must still point at this customer's inward lines.
    if (submit) await assertReturnable(tx, header.customerId, items);
    else await assertSameCustomer(tx, header.customerId, items);

    const doc = await tx.jobWorkReturn.create({
      data: {
        ...header,
        jwrNo: await nextDocumentNo(tx, "JOB_WORK_RETURN", {
          isTaken: async (no) => (await tx.jobWorkReturn.count({ where: { jwrNo: no } })) > 0,
          sequence: requestedSequence(data),
        }),
        status: submit ? "Submitted" : "Draft",
      },
      select: { id: true },
    });
    await tx.jobWorkReturnItem.createMany({ data: items.map((i) => ({ ...i, returnId: doc.id })) });
    return doc.id;
  });

  return getReturn(id);
}

async function assertSameCustomer(tx: any, customerId: string, items: { inwardItemId: string }[]) {
  const foreign = await tx.jobWorkInwardItem.count({
    where: { id: { in: items.map((i) => i.inwardItemId) }, inward: { customerId: { not: customerId } } },
  });
  if (foreign > 0) throw new Error("Some lines belong to a different customer's inward");
}

export async function updateReturn(id: string, data: ReturnInput): Promise<Return> {
  const clean = sanitizeReturn(data);
  const { items, ...header } = clean;

  await prisma.$transaction(async (tx) => {
    const current = await tx.jobWorkReturn.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw new Error("Job work return not found");
    if (current.status !== "Draft") {
      throw new Error(`A ${current.status.toLowerCase()} return cannot be edited. Void it and raise a new one.`);
    }
    await assertSameCustomer(tx, header.customerId, items);

    await tx.jobWorkReturnItem.deleteMany({ where: { returnId: id } });
    await tx.jobWorkReturnItem.createMany({ data: items.map((i) => ({ ...i, returnId: id })) });
    await tx.jobWorkReturn.update({ where: { id }, data: header, select: { id: true } });
  });

  return getReturn(id);
}

export async function submitReturn(id: string): Promise<Return> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.jobWorkReturn.findUnique({
      where: { id },
      select: { status: true, customerId: true, items: { select: { inwardItemId: true, quantity: true } } },
    });
    if (!current) throw new Error("Job work return not found");
    if (current.status !== "Draft") throw new Error(`This return is already ${current.status}`);
    if (current.items.length === 0) throw new Error("Cannot submit a return with no items");

    await assertReturnable(
      tx,
      current.customerId,
      current.items.map((i) => ({ inwardItemId: i.inwardItemId, quantity: num(i.quantity) })),
    );
    await tx.jobWorkReturn.update({ where: { id }, data: { status: "Submitted" }, select: { id: true } });
  });

  return getReturn(id);
}

/** Puts the returned quantity back into the inward's pending balance. */
export async function voidReturn(id: string): Promise<Return> {
  const current = await prisma.jobWorkReturn.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new Error("Job work return not found");
  if (current.status === "Void") throw new Error("This return is already void");

  await prisma.jobWorkReturn.update({ where: { id }, data: { status: "Void" }, select: { id: true } });
  return getReturn(id);
}

/**
 * Inward lines a return can still draw on, for the return form's picker:
 * Submitted inwards with a positive balance, optionally for one customer.
 */
export async function getPendingInwardLines(customerId = "") {
  const inwards = await getInwards("", "Submitted", customerId);
  return inwards.flatMap((w) =>
    w.items
      .filter((i) => i.balanceQty > 0)
      .map((i) => ({
        id: i.id,
        inwardId: w.id,
        jwiNo: w.jwiNo,
        date: w.date,
        customerId: w.customerId,
        customerName: w.customerName,
        workOrderNo: w.workOrderNo,
        customerDcNo: w.customerDcNo,
        partNo: i.partNo,
        description: i.description,
        uomName: i.uomName,
        quantity: i.quantity,
        returnedQty: i.returnedQty,
        balanceQty: i.balanceQty,
      })),
  );
}
