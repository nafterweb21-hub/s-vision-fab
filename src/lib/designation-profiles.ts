import { prisma } from "@/lib/prisma";

// Designations are master data and are never hard-deleted; `isDeleted` is the Void flag.
// Employees store the designation *name* as text, and ProcessProfile.allowedDesignations
// gates Production Terminal access, so a designation's name is fixed once created.

/** Non-voided designations (shape consumed by the employee form and process mapping). */
export async function getDesignationProfiles() {
  return await prisma.designationProfile.findMany({
    where: { isDeleted: false },
    orderBy: { createdAt: "desc" },
  });
}

export async function getDesignationProfileById(id: string) {
  return await prisma.designationProfile.findUnique({ where: { id } });
}

export type DesignationListRow = {
  id: string;
  designation: string;
  remark: string | null;
  status: string;
  voided: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  /** Employees whose designation text matches this name (any status). */
  employees: number;
  /** Sub processes this designation may run in the Production Terminal. */
  processes: number;
};

/** Every designation, voided included, with usage counts, for the list screen. */
export async function getDesignationListRows(): Promise<DesignationListRow[]> {
  const [rows, usage] = await Promise.all([
    prisma.designationProfile.findMany({
      orderBy: { designation: "asc" },
      include: { _count: { select: { allowedSubProcesses: true } } },
    }),
    prisma.employee.groupBy({ by: ["designation"], _count: { _all: true }, where: { designation: { not: null } } }),
  ]);
  const byName = new Map<string, number>();
  for (const u of usage) {
    const key = (u.designation ?? "").trim().toLowerCase();
    byName.set(key, (byName.get(key) ?? 0) + u._count._all);
  }
  return rows.map((r) => ({
    id: r.id,
    designation: r.designation,
    remark: r.remark,
    status: r.status,
    voided: r.isDeleted,
    createdBy: r.createdBy,
    updatedBy: r.updatedBy,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    employees: byName.get(r.designation.toLowerCase()) ?? 0,
    processes: r._count.allowedSubProcesses,
  }));
}

export async function createDesignationProfile(data: { designation: string; remark?: string | null; createdBy?: string }) {
  const designation = data.designation.trim();
  if (!designation) throw new Error("Designation is required.");
  if (designation.length > 100) throw new Error("Designation must be 100 characters or fewer.");

  const existing = await prisma.designationProfile.findFirst({
    where: { designation: { equals: designation, mode: "insensitive" } },
  });
  if (existing && !existing.isDeleted) throw new Error(`Designation "${existing.designation}" already exists.`);
  if (existing) {
    // The name is unique, so a voided designation can't be re-created. Say so rather than
    // silently reviving it together with its old process access.
    throw new Error(`Designation "${existing.designation}" was voided and cannot be reused. Choose a different name.`);
  }

  return await prisma.designationProfile.create({
    data: { designation, remark: data.remark?.trim() || null, createdBy: data.createdBy, updatedBy: data.createdBy, status: "Active" },
  });
}

/** Only the remark is editable: the name is referenced by employees and is fixed. */
export async function updateDesignationRemark(id: string, remark: string | null | undefined, updatedBy?: string) {
  const current = await getDesignationProfileById(id);
  if (!current) throw new Error("Designation not found.");
  if (current.isDeleted) throw new Error("A voided designation cannot be changed.");
  return await prisma.designationProfile.update({ where: { id }, data: { remark: remark?.trim() || null, updatedBy } });
}

export async function toggleDesignationStatus(id: string, updatedBy?: string) {
  const current = await getDesignationProfileById(id);
  if (!current) throw new Error("Designation not found.");
  if (current.isDeleted) throw new Error("A voided designation cannot be changed.");
  return await prisma.designationProfile.update({
    where: { id },
    data: { status: current.status === "Active" ? "Inactive" : "Active", updatedBy },
  });
}

/**
 * Void (soft delete). Refused while active employees still carry the designation or sub processes
 * are mapped to it, since voiding would silently change who can run what in the terminal.
 */
export async function voidDesignationProfile(id: string, updatedBy?: string) {
  const current = await prisma.designationProfile.findUnique({
    where: { id },
    include: { _count: { select: { allowedSubProcesses: true } } },
  });
  if (!current) throw new Error("Designation not found.");
  if (current.isDeleted) return current;

  const employees = await prisma.employee.count({
    where: { designation: { equals: current.designation, mode: "insensitive" }, status: "Active" },
  });
  const processes = current._count.allowedSubProcesses;
  const blockers = [
    employees ? `${employees} active employee${employees === 1 ? "" : "s"}` : null,
    processes ? `${processes} mapped sub process${processes === 1 ? "" : "es"}` : null,
  ].filter(Boolean);
  if (blockers.length) {
    throw new Error(`Cannot void "${current.designation}": still used by ${blockers.join(" and ")}. Reassign them first, or deactivate instead.`);
  }

  return await prisma.designationProfile.update({ where: { id }, data: { isDeleted: true, status: "Inactive", updatedBy } });
}
