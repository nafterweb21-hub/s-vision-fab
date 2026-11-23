import { NextRequest, NextResponse } from "next/server";
import { getReportContext, getWoCosting } from "@/lib/wo-costing";

/** WO Costing Report (spec: docs/spec/reports.md §2). Only Completed work orders appear. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const get = (k: string) => sp.get(k)?.trim() || undefined;

  try {
    const [rows, context] = await Promise.all([
      getWoCosting({
        status: "Completed",
        workOrderNo: get("workOrderNo"),
        customer: get("customer"),
        projectCode: get("projectCode"),
        customerRef: get("customerRef"),
        jobDescription: get("jobDescription"),
        dateFrom: get("dateFrom"),
        dateTo: get("dateTo"),
      }),
      getReportContext(),
    ]);
    return NextResponse.json({ ...context, rows });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("WO Costing Report Error:", error);
    return NextResponse.json({ error: message || "Failed to load report" }, { status: 500 });
  }
}
