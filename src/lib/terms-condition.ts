import { prisma } from "@/lib/prisma";

export async function getTermsConditions() {
  return await prisma.termsAndConditionProfile.findMany({
    orderBy: { createdAt: "desc" },
  });
}

export async function getTermsCondition(id: string) {
  return await prisma.termsAndConditionProfile.findUnique({
    where: { id },
  });
}

export async function createTermsCondition(data: { name: string; content: string; remark?: string }) {
  const name = data.name.trim();
  const content = data.content.trim();
  if (!name) throw new Error("Name is required.");
  if (!content) throw new Error("Content is required.");

  const existing = await prisma.termsAndConditionProfile.findUnique({ where: { name } });
  if (existing) {
    throw new Error("A Terms and Condition profile with this name already exists.");
  }
  return await prisma.termsAndConditionProfile.create({
    data: { name, content, remark: data.remark?.trim() || null },
  });
}

/** Content, remark and Active/Inactive status can change; the name is fixed once saved. */
export async function updateTermsCondition(id: string, data: { name?: string; content?: string; remark?: string; status?: string }) {
  const existing = await prisma.termsAndConditionProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Profile not found.");
  if (existing.status === "Void") throw new Error("A voided Terms and Condition profile cannot be changed.");
  if (data.name !== undefined && data.name.trim() !== existing.name) throw new Error("The name cannot be changed once saved.");
  if (data.status !== undefined && data.status !== "Active" && data.status !== "Inactive") {
    throw new Error("Status must be Active or Inactive; use Void to void.");
  }
  if (data.content !== undefined && !data.content.trim()) throw new Error("Content is required.");

  return await prisma.termsAndConditionProfile.update({
    where: { id },
    data: {
      ...(data.content !== undefined ? { content: data.content.trim() } : {}),
      ...(data.remark !== undefined ? { remark: data.remark.trim() || null } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    },
  });
}

/** Void a profile (status "Void"). Kept for audit; cannot be undone. Quotations keep their own copy of the text. */
export async function voidTermsCondition(id: string) {
  const existing = await prisma.termsAndConditionProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Profile not found.");
  if (existing.status === "Void") return existing;
  return await prisma.termsAndConditionProfile.update({
    where: { id },
    data: { status: "Void" },
  });
}
