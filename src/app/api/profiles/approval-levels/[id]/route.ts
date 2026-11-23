import { NextRequest, NextResponse } from "next/server";
import { saveApprovalBand, setApprovalBandStatus } from "@/lib/approval-levels";

type Ctx = { params: Promise<{ id: string }> };

/** Edit band fields and approvers. Status is not changed here. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const res = await saveApprovalBand(await req.json(), id);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ success: true, data: res.data });
  } catch (error) {
    console.error("PUT /api/profiles/approval-levels/[id] failed:", error);
    return NextResponse.json({ error: "Failed to update approval level profile" }, { status: 500 });
  }
}

/** { status: "Active" | "Inactive" | "Void" }. There is no DELETE: the spec is void-only. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const { id } = await params;
    const body = await req.json();
    const res = await setApprovalBandStatus(id, String(body.status ?? ""));
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/profiles/approval-levels/[id] failed:", error);
    return NextResponse.json({ error: "Failed to change approval band status" }, { status: 500 });
  }
}
