"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { checkAndCompleteRoutingProcess } from "@/app/terminal/actions";
import { RecordStatus } from "@/lib/status";
import { machiningRow, sprayRow, weldingRow, type ParamRow, type ParamType } from "./rows";

const timesheetInclude = {
  timesheet: {
    include: {
      employee: true,
      routingProcess: {
        include: { inProcess: { include: { workOrder: { include: { customer: true } } } } },
      },
    },
  },
} as const;

export async function getPendingParameters(): Promise<Record<ParamType, ParamRow[]>> {
  const where = { status: "Pending" }; // created by Production Terminal scan-out

  const [welding, sprayPainting, machining] = await Promise.all([
    prisma.processParameterWelding.findMany({
      where,
      include: { ...timesheetInclude, typeOfJoint: true, weldingMachine: true, materialTypes: true, weldingTypes: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.processParameterSprayPainting.findMany({
      where,
      include: timesheetInclude,
      orderBy: { createdAt: "desc" },
    }),
    prisma.processParameterMachining.findMany({
      where,
      include: { ...timesheetInclude, machine: true, toolLists: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  // Round-trip through JSON so Decimal / Date values become plain strings.
  const plain = <T,>(v: T) => JSON.parse(JSON.stringify(v));
  return {
    Welding: plain(welding).map(weldingRow),
    SprayPainting: plain(sprayPainting).map(sprayRow),
    Machining: plain(machining).map(machiningRow),
  };
}

export async function getConfirmationOptions() {
  const [employees, elcometers] = await Promise.all([
    prisma.employee.findMany({
      where: { status: RecordStatus.Active },
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    prisma.elcometerProfile.findMany({
      where: { status: "Active" },
      select: { id: true, serialNo: true },
      orderBy: { serialNo: "asc" },
    }),
  ]);
  return { employees, elcometers };
}

export async function confirmParameters(
  type: ParamType,
  ids: string[],
  employeeId: string,
  elcometerId?: string
): Promise<{ success: true; count: number } | { success: false; error: string }> {
  try {
    if (!ids.length) return { success: false, error: "Select at least one record." };
    if (!employeeId) return { success: false, error: "Select who is confirming." };

    const data: {
      status: string;
      confirmedById: string;
      confirmedDate: Date;
      elcometerSerialNoId?: string;
      elcometerName?: string;
    } = { status: "Confirmed", confirmedById: employeeId, confirmedDate: new Date() };

    if (type === "SprayPainting") {
      if (!elcometerId) return { success: false, error: "Elcometer Serial No is required for Spray Painting." };
      const elc = await prisma.elcometerProfile.findUnique({ where: { id: elcometerId }, select: { serialNo: true } });
      if (!elc) return { success: false, error: "Selected elcometer no longer exists." };
      data.elcometerSerialNoId = elcometerId;
      data.elcometerName = elc.serialNo;
    }

    // Only records still pending: a second click (or another supervisor) must not re-stamp them.
    const where = { id: { in: ids }, status: "Pending" };
    const select = { timesheet: { select: { routingProcessId: true } } } as const;

    let params: { timesheet: { routingProcessId: string } }[] = [];
    let count = 0;
    if (type === "Welding") {
      params = await prisma.processParameterWelding.findMany({ where, select });
      count = (await prisma.processParameterWelding.updateMany({ where, data })).count;
    } else if (type === "SprayPainting") {
      params = await prisma.processParameterSprayPainting.findMany({ where, select });
      count = (await prisma.processParameterSprayPainting.updateMany({ where, data })).count;
    } else {
      params = await prisma.processParameterMachining.findMany({ where, select });
      count = (await prisma.processParameterMachining.updateMany({ where, data })).count;
    }

    for (const rpId of new Set(params.map((p) => p.timesheet.routingProcessId))) {
      await checkAndCompleteRoutingProcess(rpId);
    }

    revalidatePath("/dashboard/production/process-parameter-confirmation");
    return { success: true, count };
  } catch (err) {
    console.error("confirmParameters error:", err);
    return { success: false, error: err instanceof Error ? err.message : "Failed to confirm parameters" };
  }
}
