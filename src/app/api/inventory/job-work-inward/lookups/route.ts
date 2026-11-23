import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/authz";
import { RecordStatus } from "@/lib/status";

/**
 * Picker options for the Job Work Inward form. A static segment outranks
 * `[id]`, so this never resolves as a document id.
 */
export async function GET() {
  const { error } = await requirePermission("JOB_WORK_INWARD", "v");
  if (error) return error;

  try {
    const [customers, workOrders, employees, uoms] = await Promise.all([
      prisma.customerProfile.findMany({
        where: { status: "Active" },
        select: { id: true, customerName: true, customerCode: true },
        orderBy: { customerName: "asc" },
      }),
      prisma.workOrder.findMany({
        where: { status: { notIn: ["Completed", "Cancelled", "Void"] } },
        select: { workOrderNo: true, customerId: true, jobDescription: true, partName: true },
        orderBy: { date: "desc" },
      }),
      // Employee.status is upper-cased, unlike every other master table.
      prisma.employee.findMany({
        where: { status: RecordStatus.Active },
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
      prisma.uomProfile.findMany({
        where: { status: "Active" },
        select: { id: true, uomName: true },
        orderBy: { uomName: "asc" },
      }),
    ]);

    return NextResponse.json({
      customers: customers.map((c) => ({ id: c.id, label: c.customerName, code: c.customerCode })),
      workOrders: workOrders.map((w) => ({
        workOrderNo: w.workOrderNo,
        customerId: w.customerId,
        jobDescription: w.jobDescription ?? w.partName ?? "",
      })),
      employees: employees.map((e) => ({ id: e.id, label: `${e.name} (${e.code})` })),
      uoms: uoms.map((u) => ({ id: u.id, label: u.uomName })),
    });
  } catch (error: any) {
    console.error(error);
    return NextResponse.json({ error: error.message || "Failed to fetch lookups" }, { status: 500 });
  }
}
