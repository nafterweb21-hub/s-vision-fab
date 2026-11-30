import { prisma } from "@/lib/prisma";

export async function getCategories() {
  return prisma.materialCategory.findMany({
    where: { NOT: { status: "Void" } },
    orderBy: { name: "asc" },
  });
}

export async function createCategory(data: { name: string; description?: string | null }) {
  const existing = await prisma.materialCategory.findUnique({ where: { name: data.name } });
  if (existing) throw new Error(`Category "${data.name}" already exists.`);

  return prisma.materialCategory.create({
    data: {
      name: data.name,
      description: data.description || null,
    },
  });
}

export async function getMaterials() {
  return prisma.materialProfile.findMany({
    include: { category: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function getMaterialById(id: string) {
  return prisma.materialProfile.findUnique({
    where: { id },
    include: { category: true },
  });
}

export async function createMaterial(data: {
  partNo?: string;
  description: string;
  shape: string;
  size?: string;
  categoryId: string;
  remark?: string;
  imageUrl?: string | null;
}) {
  const partNo = data.partNo?.trim() || null;
  const description = data.description.trim();
  if (!description) throw new Error("Description is required.");
  if (!data.shape.trim()) throw new Error("Shape is required.");
  if (!data.categoryId) throw new Error("Material Category is required.");

  // Both are unique; name the clash instead of surfacing Prisma's P2002.
  const [dupPart, dupDesc] = await Promise.all([
    partNo ? prisma.materialProfile.findUnique({ where: { partNo }, select: { id: true } }) : null,
    prisma.materialProfile.findUnique({ where: { description }, select: { id: true } }),
  ]);
  if (dupPart) throw new Error(`Part No "${partNo}" already exists.`);
  if (dupDesc) throw new Error(`A material with the description "${description}" already exists.`);

  return prisma.materialProfile.create({
    data: {
      partNo,
      description,
      shape: data.shape.trim(),
      size: data.size?.trim() || null,
      categoryId: data.categoryId,
      remark: data.remark?.trim() || null,
      imageUrl: data.imageUrl || null,
    },
  });
}

/** Part No and description are fixed once saved; everything else can change. Voided materials are frozen. */
export async function updateMaterial(
  id: string,
  data: {
    shape?: string;
    size?: string | null;
    categoryId?: string;
    remark?: string | null;
    imageUrl?: string | null;
    status?: string;
  }
) {
  const existing = await prisma.materialProfile.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new Error("Material not found.");
  if (existing.status === "Void") throw new Error("A voided material cannot be changed.");
  if (data.status !== undefined && data.status !== "Active" && data.status !== "Inactive") {
    throw new Error("Status must be Active or Inactive; use Void to void.");
  }
  if (data.shape !== undefined && !data.shape.trim()) throw new Error("Shape is required.");

  return prisma.materialProfile.update({
    where: { id },
    data: {
      shape: data.shape?.trim(),
      size: data.size !== undefined ? data.size?.trim() || null : undefined,
      categoryId: data.categoryId || undefined,
      remark: data.remark !== undefined ? data.remark?.trim() || null : undefined,
      imageUrl: data.imageUrl !== undefined ? data.imageUrl || null : undefined,
      status: data.status,
    },
  });
}

/**
 * Void a material (status "Void"). It drops out of PO / PR pickers but stays on
 * past documents and in Inventory, so stock is never hidden. Cannot be undone.
 */
export async function voidMaterial(id: string) {
  const existing = await prisma.materialProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Material not found.");
  if (existing.status === "Void") return existing;
  return prisma.materialProfile.update({ where: { id }, data: { status: "Void" } });
}
