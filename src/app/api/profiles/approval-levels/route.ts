import { NextRequest, NextResponse } from "next/server";
import { getApprovalBands, saveApprovalBand } from "@/lib/approval-levels";

export async function GET() {
  try {
    return NextResponse.json(await getApprovalBands());
  } catch (error) {
    console.error("GET /api/profiles/approval-levels failed:", error);
    return NextResponse.json({ error: "Failed to fetch approval level profiles" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const res = await saveApprovalBand(await req.json());
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ success: true, data: res.data });
  } catch (error) {
    console.error("POST /api/profiles/approval-levels failed:", error);
    return NextResponse.json({ error: "Failed to create approval level profile" }, { status: 500 });
  }
}
