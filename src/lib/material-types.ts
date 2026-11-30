import { prisma } from "@/lib/prisma";

export async function getMaterialTypes() {
  return prisma.materialType.findMany({ orderBy: { type: "asc" } });
}

export async function createMaterialType(data: { type: string; remark?: string | null; status?: string }) {
  const type = data.type.trim();
  if (!type) throw new Error("Type is required.");
  const status = data.status ?? "Active";
  if (status !== "Active" && status !== "Inactive") throw new Error("Status must be Active or Inactive.");

  const existing = await prisma.materialType.findUnique({ where: { type } });
  if (existing) throw new Error(`Material Type "${type}" already exists.`);

  return prisma.materialType.create({
    data: { type, remark: data.remark?.trim() || null, status },
  });
}

/** Remark and Active/Inactive status can change; the type name is fixed once saved. Voided types are frozen. */
export async function updateMaterialType(id: string, data: { remark?: string | null; status?: string }) {
  const existing = await prisma.materialType.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new Error("Material type not found.");
  if (existing.status === "Void") throw new Error("A voided material type cannot be changed.");
  if (data.status !== undefined && data.status !== "Active" && data.status !== "Inactive") {
    throw new Error("Status must be Active or Inactive; use Void to void.");
  }

  return prisma.materialType.update({
    where: { id },
    data: {
      remark: data.remark !== undefined ? data.remark?.trim() || null : undefined,
      status: data.status,
    },
  });
}

/** Void a material type (status "Void"). Kept for audit and on existing stock items; cannot be undone. */
export async function voidMaterialType(id: string) {
  const existing = await prisma.materialType.findUnique({ where: { id } });
  if (!existing) throw new Error("Material type not found.");
  if (existing.status === "Void") return existing;
  return prisma.materialType.update({ where: { id }, data: { status: "Void" } });
}
