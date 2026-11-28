import { prisma } from "@/lib/prisma";
import type { PaymentTermProfile } from "@/generated/prisma";

export interface PaymentTerm {
  id: string;
  name: string;
  days: number;
  remark: string | null;
  /** Pre-selected on new invoices; at most one term is the default. */
  isDefault: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

function toPaymentTerm(item: PaymentTermProfile): PaymentTerm {
  return {
    id: item.id,
    name: item.name,
    days: item.days,
    remark: item.remark,
    isDefault: item.isDefault,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function getPaymentTerms(): Promise<PaymentTerm[]> {
  const rows = await prisma.paymentTermProfile.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(toPaymentTerm);
}

export async function createPaymentTerm(data: {
  name: string;
  days: number;
  remark?: string;
}): Promise<PaymentTerm> {
  const existing = await prisma.paymentTermProfile.findUnique({ where: { name: data.name } });
  if (existing) throw new Error("Payment Term already exists");

  const created = await prisma.paymentTermProfile.create({
    data: {
      name: data.name,
      days: data.days,
      remark: data.remark || null,
    },
  });
  return toPaymentTerm(created);
}

export async function updatePaymentTerm(
  id: string,
  data: { days?: number; remark?: string | null; status?: string }
): Promise<PaymentTerm> {
  const existing = await prisma.paymentTermProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Payment Term not found");
  if (existing.status === "Void") throw new Error("A voided payment term cannot be changed");
  if (data.status === "Void") throw new Error("Use Void to void a payment term");

  const updated = await prisma.paymentTermProfile.update({
    where: { id },
    data: {
      days: data.days !== undefined ? data.days : undefined,
      remark: data.remark !== undefined ? data.remark : undefined,
      status: data.status,
      // An inactive term can't stay the invoice default.
      ...(data.status && data.status !== "Active" ? { isDefault: false } : {}),
    },
  });
  return toPaymentTerm(updated);
}

/** Makes `id` the single default payment term, or clears it when `isDefault` is false. */
export async function setDefaultPaymentTerm(id: string, isDefault: boolean): Promise<PaymentTerm> {
  const existing = await prisma.paymentTermProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Payment Term not found");
  if (isDefault && existing.status !== "Active") throw new Error("Only an active payment term can be the default");

  const updated = await prisma.$transaction(async (tx) => {
    if (isDefault) {
      await tx.paymentTermProfile.updateMany({ where: { isDefault: true, NOT: { id } }, data: { isDefault: false } });
    }
    return tx.paymentTermProfile.update({ where: { id }, data: { isDefault } });
  });
  return toPaymentTerm(updated);
}

/** Void a payment term (status "Void"). Kept for audit on past documents; cannot be undone. */
export async function voidPaymentTerm(id: string): Promise<PaymentTerm> {
  const existing = await prisma.paymentTermProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Payment Term not found");
  if (existing.status === "Void") return toPaymentTerm(existing);

  const updated = await prisma.paymentTermProfile.update({
    where: { id },
    data: { status: "Void", isDefault: false },
  });
  return toPaymentTerm(updated);
}
