// Prisma-backed implementations of the legacy "db-fallback" API surface.
// Name kept for import stability; all calls now hit PostgreSQL.
// The MaterialCategory wrappers map external `category`/`remark` to the
// schema's `name`/`description` so existing routes don't need changes.

import { prisma } from "@/lib/prisma";
import * as mt from "@/lib/material-types";

// ===== Users =====
export async function getUsers() {
  const rows = await prisma.user.findMany({ orderBy: { name: "asc" } });
  return rows.map((u) => ({
    id: u.id,
    name: u.name || "",
    email: u.email,
    status: "Active",
  }));
}

// ===== Material Categories =====
// External shape uses { category, remark }; schema uses { name, description }.
type CategoryRow = { id: string; name: string; description: string | null; status: string; createdAt: Date; updatedAt: Date; _count?: { materials: number } };

function fromCategoryRow(row: CategoryRow) {
  return {
    id: row.id,
    category: row.name,
    remark: row.description,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    /** Material profiles filed under this category (any status). */
    materialCount: row._count?.materials ?? 0,
  };
}

const withCount = { _count: { select: { materials: true } } } as const;

function checkCategoryStatus(status: string) {
  if (status !== "Active" && status !== "Inactive") throw new Error("Status must be Active or Inactive; use Void to void.");
}

async function editableCategory(id: string) {
  const existing = await prisma.materialCategory.findUnique({ where: { id }, select: { status: true } });
  if (!existing) throw new Error("Category not found.");
  if (existing.status === "Void") throw new Error("A voided category cannot be changed.");
}

export async function getMaterialCategories() {
  const rows = await prisma.materialCategory.findMany({ orderBy: { name: "asc" }, include: withCount });
  return rows.map(fromCategoryRow);
}

/** The category name is fixed once saved; only the remark and Active/Inactive status change. */
export async function saveMaterialCategory(data: {
  id?: string;
  category: string;
  remark: string | null;
  status: string;
}) {
  checkCategoryStatus(data.status);
  const remark = data.remark?.trim() || null;
  if (data.id) {
    await editableCategory(data.id);
    const updated = await prisma.materialCategory.update({
      where: { id: data.id },
      data: { description: remark, status: data.status },
      include: withCount,
    });
    return fromCategoryRow(updated);
  }
  const name = data.category.trim();
  const dup = await prisma.materialCategory.findUnique({ where: { name } });
  if (dup) throw new Error(`Category "${name}" already exists.`);

  const created = await prisma.materialCategory.create({
    data: { name, description: remark, status: data.status },
    include: withCount,
  });
  return fromCategoryRow(created);
}

export async function toggleMaterialCategoryStatus(id: string, status: string) {
  checkCategoryStatus(status);
  await editableCategory(id);
  const row = await prisma.materialCategory.update({ where: { id }, data: { status }, include: withCount });
  return fromCategoryRow(row);
}

/** Void a category (status "Void"). Materials already filed under it keep it. Cannot be undone. */
export async function voidMaterialCategory(id: string) {
  const row = await prisma.materialCategory.update({ where: { id }, data: { status: "Void" }, include: withCount });
  return fromCategoryRow(row);
}

// ===== Material Types =====
// Delegates to lib/material-types so the API and the server actions share one set of rules.
export async function getMaterialTypes() {
  return mt.getMaterialTypes();
}

export async function saveMaterialType(data: {
  id?: string;
  type: string;
  remark: string | null;
  status: string;
}) {
  if (data.id) return mt.updateMaterialType(data.id, { remark: data.remark, status: data.status });
  return mt.createMaterialType(data);
}

export async function toggleMaterialTypeStatus(id: string, status: string) {
  return mt.updateMaterialType(id, { status });
}

export async function voidMaterialType(id: string) {
  return mt.voidMaterialType(id);
}

// ===== Main Processes =====
export async function getMainProcesses() {
  return prisma.mainProcess.findMany({ orderBy: { process: "asc" } });
}

export async function saveMainProcess(data: {
  id?: string;
  process: string;
  remark: string | null;
  status: string;
}) {
  if (data.id) {
    return prisma.mainProcess.update({
      where: { id: data.id },
      data: { remark: data.remark, status: data.status },
    });
  }
  const dup = await prisma.mainProcess.findUnique({ where: { process: data.process } });
  if (dup) throw new Error(`Main Process "${data.process}" already exists.`);

  return prisma.mainProcess.create({
    data: { process: data.process, remark: data.remark, status: data.status },
  });
}

export async function toggleMainProcessStatus(id: string, status: string) {
  return prisma.mainProcess.update({ where: { id }, data: { status } });
}

export async function voidMainProcess(id: string) {
  return prisma.mainProcess.update({ where: { id }, data: { status: "Void" } });
}

// ===== Process Profiles =====
export async function getProcessProfiles() {
  const rows = await prisma.processProfile.findMany({
    include: { mainProcess: true },
    orderBy: { routingProcess: "asc" },
  });
  return rows.map((p) => ({ ...p, costPerMinute: Number(p.costPerMinute) }));
}

export async function saveProcessProfile(data: {
  id?: string;
  mainProcessId: string;
  routingProcess: string;
  welding: boolean;
  sprayPainting: boolean;
  machining: boolean;
  costPerMinute: number;
  remark: string | null;
  status: string;
}) {
  if (data.id) {
    return prisma.processProfile.update({
      where: { id: data.id },
      data: {
        mainProcessId: data.mainProcessId,
        welding: data.welding,
        sprayPainting: data.sprayPainting,
        machining: data.machining,
        costPerMinute: data.costPerMinute,
        remark: data.remark,
        status: data.status,
      },
    });
  }
  const dup = await prisma.processProfile.findUnique({
    where: { routingProcess: data.routingProcess },
  });
  if (dup) throw new Error(`Routing Process "${data.routingProcess}" already exists.`);

  return prisma.processProfile.create({
    data: {
      mainProcessId: data.mainProcessId,
      routingProcess: data.routingProcess,
      welding: data.welding,
      sprayPainting: data.sprayPainting,
      machining: data.machining,
      costPerMinute: data.costPerMinute,
      remark: data.remark,
      status: data.status,
    },
  });
}

export async function toggleProcessProfileStatus(id: string, status: string) {
  return prisma.processProfile.update({ where: { id }, data: { status } });
}

export async function voidProcessProfile(id: string) {
  return prisma.processProfile.update({ where: { id }, data: { status: "Void" } });
}

// ===== Welding Types =====
export async function getWeldingTypes() {
  return prisma.weldingTypeProfile.findMany({ orderBy: { type: "asc" } });
}

export async function saveWeldingType(data: {
  id?: string;
  type: string;
  remark: string | null;
  status: string;
}) {
  if (data.id) {
    return prisma.weldingTypeProfile.update({
      where: { id: data.id },
      data: { remark: data.remark, status: data.status },
    });
  }
  const dup = await prisma.weldingTypeProfile.findUnique({ where: { type: data.type } });
  if (dup) throw new Error(`Welding Type "${data.type}" already exists.`);

  return prisma.weldingTypeProfile.create({
    data: { type: data.type, remark: data.remark, status: data.status },
  });
}

export async function toggleWeldingTypeStatus(id: string, status: string) {
  return prisma.weldingTypeProfile.update({ where: { id }, data: { status } });
}

export async function voidWeldingType(id: string) {
  return prisma.weldingTypeProfile.update({ where: { id }, data: { status: "Void" } });
}

// ===== Joint Profiles =====
export async function getJointProfiles() {
  return prisma.jointProfile.findMany({ orderBy: { joint: "asc" } });
}

export async function saveJointProfile(data: {
  id?: string;
  joint: string;
  remark: string | null;
  status: string;
}) {
  if (data.id) {
    return prisma.jointProfile.update({
      where: { id: data.id },
      data: { remark: data.remark, status: data.status },
    });
  }
  const dup = await prisma.jointProfile.findUnique({ where: { joint: data.joint } });
  if (dup) throw new Error(`Joint "${data.joint}" already exists.`);

  return prisma.jointProfile.create({
    data: { joint: data.joint, remark: data.remark, status: data.status },
  });
}

export async function toggleJointProfileStatus(id: string, status: string) {
  return prisma.jointProfile.update({ where: { id }, data: { status } });
}

export async function voidJointProfile(id: string) {
  return prisma.jointProfile.update({ where: { id }, data: { status: "Void" } });
}

// ===== Painting Method Profiles =====
export async function getPaintingMethodProfiles() {
  return prisma.paintingMethodProfile.findMany({ orderBy: { method: "asc" } });
}

export async function savePaintingMethodProfile(data: {
  id?: string;
  method: string;
  remark: string | null;
  status: string;
}) {
  if (data.id) {
    return prisma.paintingMethodProfile.update({
      where: { id: data.id },
      data: { remark: data.remark, status: data.status },
    });
  }
  const dup = await prisma.paintingMethodProfile.findUnique({ where: { method: data.method } });
  if (dup) throw new Error(`Method "${data.method}" already exists.`);

  return prisma.paintingMethodProfile.create({
    data: { method: data.method, remark: data.remark, status: data.status },
  });
}

export async function togglePaintingMethodStatus(id: string, status: string) {
  return prisma.paintingMethodProfile.update({ where: { id }, data: { status } });
}

export async function voidPaintingMethodProfile(id: string) {
  return prisma.paintingMethodProfile.update({ where: { id }, data: { status: "Void" } });
}

// ===== Incoterm Profiles =====
export async function getIncotermProfiles() {
  return prisma.incotermProfile.findMany({ orderBy: { incoterm: "asc" } });
}

export async function saveIncotermProfile(data: {
  id?: string;
  incoterm: string;
  remark: string | null;
  status: string;
}) {
  if (data.status !== "Active" && data.status !== "Inactive") throw new Error("Status must be Active or Inactive.");
  if (data.id) {
    const existing = await prisma.incotermProfile.findUnique({ where: { id: data.id } });
    if (!existing) throw new Error("Incoterm not found.");
    if (existing.status === "Void") throw new Error("A voided incoterm cannot be changed.");
    // The incoterm code itself is immutable once saved.
    return prisma.incotermProfile.update({
      where: { id: data.id },
      data: { remark: data.remark, status: data.status },
    });
  }
  const dup = await prisma.incotermProfile.findUnique({ where: { incoterm: data.incoterm } });
  if (dup) throw new Error(`Incoterm "${data.incoterm}" already exists.`);

  return prisma.incotermProfile.create({
    data: { incoterm: data.incoterm, remark: data.remark, status: data.status },
  });
}

export async function toggleIncotermStatus(id: string, status: string) {
  if (status !== "Active" && status !== "Inactive") throw new Error("Status must be Active or Inactive; use Void to void.");
  const existing = await prisma.incotermProfile.findUnique({ where: { id } });
  if (!existing) throw new Error("Incoterm not found.");
  if (existing.status === "Void") throw new Error("A voided incoterm cannot be re-activated.");
  return prisma.incotermProfile.update({ where: { id }, data: { status } });
}

/** Void an incoterm (status "Void"). Kept for audit; cannot be undone. */
export async function voidIncotermProfile(id: string) {
  return prisma.incotermProfile.update({ where: { id }, data: { status: "Void" } });
}
