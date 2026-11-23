"use server";

import { prisma } from "@/lib/prisma";

export async function getProcessProfilesAction() {
  try {
    const data = await prisma.processProfile.findMany({
      orderBy: { routingProcess: "asc" },
      include: { allowedDesignations: { select: { id: true, designation: true } } },
    });
    return { success: true, data: JSON.parse(JSON.stringify(data)) };
  } catch (error: any) {
    console.error("getProcessProfilesAction failed:", error);
    return { success: false, error: error.message || "Failed to fetch data" };
  }
}

/** Active designations that can be mapped to a process. */
export async function getMappableDesignationsAction() {
  try {
    const data = await prisma.designationProfile.findMany({
      where: { isDeleted: false, status: "Active" },
      orderBy: { designation: "asc" },
      select: { id: true, designation: true },
    });
    return { success: true, data };
  } catch (error: any) {
    console.error("getMappableDesignationsAction failed:", error);
    return { success: false, error: error.message || "Failed to fetch designations" };
  }
}

/** Replace the allowed-designation set of several sub processes at once (one transaction). */
export async function updateProcessProfilesDesignationsAction(
  ids: string[],
  data: { allowedDesignationIds: string[] }
) {
  try {
    if (!ids.length) return { success: false, error: "Select at least one sub process" };
    const set = data.allowedDesignationIds.map((did) => ({ id: did }));
    await prisma.$transaction(
      ids.map((id) =>
        prisma.processProfile.update({ where: { id }, data: { allowedDesignations: { set } } })
      )
    );
    return { success: true };
  } catch (error: any) {
    console.error("updateProcessProfilesDesignationsAction failed:", error);
    return { success: false, error: error.message || "Failed to update designations" };
  }
}

export async function updateProcessProfileAction(
  id: string,
  data: { allowedDesignationIds: string[] }
) {
  try {
    const updated = await prisma.processProfile.update({
      where: { id },
      data: {
        allowedDesignations: { set: data.allowedDesignationIds.map((did) => ({ id: did })) },
      },
    });

    return { success: true, data: JSON.parse(JSON.stringify(updated)) };
  } catch (error: any) {
    console.error("updateProcessProfileAction failed:", error);
    return { success: false, error: error.message || "Failed to update designations" };
  }
}
