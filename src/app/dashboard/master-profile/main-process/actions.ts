"use server";

import { prisma } from "@/lib/prisma";

export async function getMainProcessesAction() {
  try {
    const data = await prisma.mainProcess.findMany({
      orderBy: { process: "asc" },
    });
    return { success: true, data };
  } catch (error: any) {
    console.error("getMainProcessesAction failed:", error);
    return { success: false, error: error.message || "Failed to fetch data" };
  }
}

export async function createMainProcessAction(data: {
  process: string;
  remark: string | null;
  outsource?: boolean;
}) {
  try {
    if (!data.process || !data.process.trim()) {
      return { success: false, error: "Process is mandatory" };
    }

    const existing = await prisma.mainProcess.findUnique({
      where: { process: data.process.trim() },
    });

    if (existing) {
      return { success: false, error: "Main process already exists" };
    }

    const created = await prisma.mainProcess.create({
      data: {
        process: data.process.trim(),
        remark: data.remark,
        outsource: !!data.outsource,
      },
    });

    return { success: true, data: created };
  } catch (error: any) {
    console.error("createMainProcessAction failed:", error);
    return { success: false, error: error.message || "Failed to create" };
  }
}

export async function updateMainProcessAction(
  id: string,
  data: {
    process?: string;
    remark: string | null;
    outsource?: boolean;
  }
) {
  try {
    let process: string | undefined;
    if (data.process !== undefined) {
      process = data.process.trim();
      if (!process) return { success: false, error: "Process is mandatory" };
      const clash = await prisma.mainProcess.findFirst({ where: { process, NOT: { id } } });
      if (clash) return { success: false, error: "Main process already exists" };
    }
    // Other records reference the main process by id, so a rename carries through everywhere.
    const updated = await prisma.mainProcess.update({
      where: { id },
      data: {
        ...(process !== undefined ? { process } : {}),
        remark: data.remark,
        ...(data.outsource !== undefined ? { outsource: data.outsource } : {}),
      },
    });

    return { success: true, data: updated };
  } catch (error: any) {
    console.error("updateMainProcessAction failed:", error);
    return { success: false, error: error.message || "Failed to update" };
  }
}

export async function toggleMainProcessStatus(id: string) {
  try {
    const existing = await prisma.mainProcess.findUnique({ where: { id } });
    if (!existing) return { success: false, error: "Not found" };

    const newStatus = existing.status === "Active" ? "Inactive" : "Active";
    const updated = await prisma.mainProcess.update({
      where: { id },
      data: { status: newStatus },
    });

    return { success: true, data: updated };
  } catch (error: any) {
    console.error("toggleMainProcessStatus failed:", error);
    return { success: false, error: error.message || "Failed to toggle status" };
  }
}

export async function deleteMainProcessAction(id: string) {
  try {
    await prisma.mainProcess.delete({
      where: { id },
    });

    return { success: true };
  } catch (error: any) {
    console.error("deleteMainProcessAction failed:", error);
    return { success: false, error: error.message || "Failed to delete" };
  }
}
