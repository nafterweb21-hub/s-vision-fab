import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/authz";
import { RecordStatus } from "@/lib/status";
import { RETURN_TYPES, getPendingInwardLines } from "@/lib/job-work";

/**
 * Picker options for the Job Work Return form: customers that still hold a
 * pending balance, and every inward line with something left to return.
 *
 * A Draft return's own lines do not count against the balance (only Submitted
 * returns do), so the balances here are exactly what a Draft may still take.
 */
export async function GET() {
  const { error } = await requirePermission("JOB_WORK_RETURN", "v");
  if (error) return error;

  try {
    const [lines, employees] = await Promise.all([
      getPendingInwardLines(),
      prisma.employee.findMany({
        where: { status: RecordStatus.Active },
        select: { id: true, name: true, code: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const customers = new Map<string, string>();
    for (const l of lines) customers.set(l.customerId, l.customerName);

    return NextResponse.json({
      customers: [...customers].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)),
      inwardLines: lines,
      employees: employees.map((e) => ({ id: e.id, label: `${e.name} (${e.code})` })),
      returnTypes: RETURN_TYPES,
    });
  } catch (error: any) {
    console.error(error);
    return NextResponse.json({ error: error.message || "Failed to fetch lookups" }, { status: 500 });
  }
}
