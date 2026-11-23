import { prisma } from "@/lib/prisma";

// File Category Profile: categories for files uploaded on Work Orders (and a small per-category library).
// Void-only: FileProfile rows cascade on category delete, so a hard delete would wipe every Work Order
// file in that category. Categories are never deleted.

export const FILE_CATEGORY_STATUSES = ["Active", "Inactive", "Void"] as const;

/** All categories (any status). Shape used by the Work Order files panel. */
export async function getFileCategories() {
  return prisma.fileCategoryProfile.findMany({ orderBy: { name: "asc" } });
}

/** Categories with how many files use them (total and attached to a Work Order). */
export async function getFileCategoriesWithCounts() {
  const [rows, grouped, woGrouped] = await Promise.all([
    prisma.fileCategoryProfile.findMany({ orderBy: { name: "asc" } }),
    prisma.fileProfile.groupBy({ by: ["fileCategoryId"], _count: { _all: true } }),
    prisma.fileProfile.groupBy({ by: ["fileCategoryId"], where: { workOrderNo: { not: null } }, _count: { _all: true } }),
  ]);
  const total = new Map(grouped.map((g) => [g.fileCategoryId, g._count._all]));
  const onWo = new Map(woGrouped.map((g) => [g.fileCategoryId, g._count._all]));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    remark: r.remark,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    fileCount: total.get(r.id) ?? 0,
    workOrderFileCount: onWo.get(r.id) ?? 0,
  }));
}

export async function getFileCategory(id: string) {
  return prisma.fileCategoryProfile.findUnique({ where: { id } });
}

export async function createFileCategory(data: { name: string; remark?: string | null }) {
  const name = (data.name ?? "").trim();
  if (!name) throw new Error("File Category name is required.");
  if (name.length > 100) throw new Error("File Category name must be 100 characters or fewer.");

  const existing = await prisma.fileCategoryProfile.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (existing) {
    throw new Error(
      existing.status === "Void"
        ? `"${existing.name}" was voided and cannot be reused. Pick a different name.`
        : `File Category "${existing.name}" already exists.`
    );
  }

  return prisma.fileCategoryProfile.create({ data: { name, remark: data.remark?.trim() || null } });
}

/** Only the remark can change: the name is fixed after creation. */
export async function updateFileCategoryRemark(id: string, remark: string | null | undefined) {
  const current = await prisma.fileCategoryProfile.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new Error("File Category not found.");
  if (current.status === "Void") throw new Error("A voided File Category cannot be changed.");
  return prisma.fileCategoryProfile.update({ where: { id }, data: { remark: remark?.trim() || null } });
}

export async function setFileCategoryStatus(id: string, status: string) {
  if (!(FILE_CATEGORY_STATUSES as readonly string[]).includes(status)) throw new Error("Invalid status.");
  const current = await prisma.fileCategoryProfile.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new Error("File Category not found.");
  if (current.status === "Void") throw new Error("A voided File Category cannot be changed.");
  return prisma.fileCategoryProfile.update({ where: { id }, data: { status } });
}

export async function getFileProfiles(categoryId: string) {
  return prisma.fileProfile.findMany({ where: { fileCategoryId: categoryId }, orderBy: { createdAt: "desc" } });
}

/** Throws unless the category exists and is Active (new uploads only go to Active categories). */
export async function assertCategoryAcceptsUploads(categoryId: string) {
  const cat = await prisma.fileCategoryProfile.findUnique({ where: { id: categoryId }, select: { status: true, name: true } });
  if (!cat) throw new Error("File Category not found.");
  if (cat.status !== "Active") throw new Error(`File Category "${cat.name}" is ${cat.status}; pick an Active category.`);
}

export async function saveFileProfile(data: { fileCategoryId: string; fileName: string; fileType: string; fileSize: number; fileUrl: string }) {
  await assertCategoryAcceptsUploads(data.fileCategoryId);
  if (!data.fileUrl || !data.fileName) throw new Error("Upload did not return a file.");
  return prisma.fileProfile.create({ data });
}

/** Removes a library file. Files attached to a Work Order are managed (and permission-checked) on that Work Order. */
export async function deleteFileProfile(id: string) {
  const file = await prisma.fileProfile.findUnique({ where: { id }, select: { workOrderNo: true } });
  if (!file) throw new Error("File not found.");
  if (file.workOrderNo) throw new Error(`This file belongs to Work Order ${file.workOrderNo}. Remove it from that Work Order.`);
  await prisma.fileProfile.delete({ where: { id } });
  return true;
}
