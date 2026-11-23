import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/authz";
import { getInward, updateInward, submitInward, voidInward } from "@/lib/job-work";

const MODULE = "JOB_WORK_INWARD";

/** Next 16 hands route params to the handler as a promise. */
type Ctx = { params: Promise<{ id: string }> };

function failed(verb: string, error: any, status: number) {
  console.error(error);
  return NextResponse.json({ error: error?.message || `Failed to ${verb} job work inward` }, { status });
}

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { error } = await requirePermission(MODULE, "v");
  if (error) return error;

  try {
    const { id } = await params;
    return NextResponse.json(await getInward(id));
  } catch (e: any) {
    return failed("fetch", e, 404);
  }
}

/** Draft only — a submitted document is frozen and can only be voided. */
export async function PUT(request: NextRequest, { params }: Ctx) {
  const { error } = await requirePermission(MODULE, "e");
  if (error) return error;

  try {
    const { id } = await params;
    return NextResponse.json(await updateInward(id, await request.json()));
  } catch (e: any) {
    return failed("update", e, 400);
  }
}

/** Status transitions. Neither ever removes the document (void-only rule). */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { error } = await requirePermission(MODULE, "e");
  if (error) return error;

  try {
    const { id } = await params;
    const { action } = await request.json();

    if (action === "submit") return NextResponse.json(await submitInward(id));
    if (action === "void") return NextResponse.json(await voidInward(id));

    return NextResponse.json(
      { error: `Unknown action "${action}". Expected "submit" or "void".` },
      { status: 400 },
    );
  } catch (e: any) {
    return failed("update", e, 400);
  }
}
