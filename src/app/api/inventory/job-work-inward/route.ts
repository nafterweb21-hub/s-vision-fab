import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/authz";
import { getInwards, createInward } from "@/lib/job-work";

const MODULE = "JOB_WORK_INWARD";

function failed(verb: string, error: any, status: number) {
  console.error(error);
  return NextResponse.json({ error: error?.message || `Failed to ${verb} job work inward` }, { status });
}

export async function GET(request: NextRequest) {
  const { error } = await requirePermission(MODULE, "v");
  if (error) return error;

  try {
    const params = request.nextUrl.searchParams;
    return NextResponse.json(await getInwards(params.get("search") || "", params.get("status") || ""));
  } catch (e: any) {
    return failed("fetch", e, 500);
  }
}

export async function POST(request: NextRequest) {
  const { error } = await requirePermission(MODULE, "c");
  if (error) return error;

  try {
    const { submit, ...data } = await request.json();
    return NextResponse.json(await createInward(data, submit === true), { status: 201 });
  } catch (e: any) {
    return failed("create", e, 400);
  }
}
