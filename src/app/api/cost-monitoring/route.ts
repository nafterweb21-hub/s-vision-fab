import { NextResponse } from "next/server";
import { getWoCosting } from "@/lib/wo-costing";

/** Live cost view over all non-void work orders. Same costing basis as the WO Costing Report. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const rows = await getWoCosting();
    const filtered = search
      ? rows.filter((r) => r.workOrderNo.toLowerCase().includes(search) || r.customerName.toLowerCase().includes(search))
      : rows;

    // Newest first, as this page has always listed.
    filtered.sort((a, b) => b.date.localeCompare(a.date));

    return NextResponse.json(
      filtered.map((r) => ({
        workOrderNo: r.workOrderNo,
        customerName: r.customerName || "Unknown",
        date: r.date,
        revenue: r.salesAmt,
        laborCost: r.manpowerCost,
        materialCost: r.purchasingCost,
        subconCost: r.subconCost,
        totalCost: r.totalCost,
        profit: r.marginAmt,
        margin: r.marginPct,
        pendingPoCost: r.pendingPoCost,
        status: r.status,
      })),
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Error fetching cost monitoring data:", error);
    return NextResponse.json(
      { error: "Failed to fetch cost monitoring data", details: message },
      { status: 500 },
    );
  }
}
