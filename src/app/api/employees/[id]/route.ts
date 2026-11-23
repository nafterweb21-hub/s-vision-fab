import { NextRequest, NextResponse } from "next/server";
import { updateEmployee } from "@/lib/employees";

// No DELETE: per spec records are never removed. Deactivate with PUT { status: "Inactive" }.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const updated = await updateEmployee(id, await req.json());
    return NextResponse.json(updated);
  } catch (error) {
    console.error("API PUT /api/employees/[id] error:", error);
    const msg = error instanceof Error ? error.message : "Failed to update employee";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
