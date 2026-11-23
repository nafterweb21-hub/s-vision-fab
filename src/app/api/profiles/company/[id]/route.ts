import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseCompanyInput } from "@/lib/company-profile";

const STATUSES = ["Active", "Inactive", "Void"];

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const profile = await prisma.companyProfile.findUnique({ where: { id } });
    if (!profile) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    return NextResponse.json(profile);
  } catch (error) {
    console.error("GET /api/profiles/company/[id] failed:", error);
    return NextResponse.json({ error: "Failed to fetch company profile" }, { status: 500 });
  }
}

// Edits, status changes and Void all go through PATCH. There is no DELETE: the spec is void-only.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();

    const current = await prisma.companyProfile.findUnique({ where: { id }, select: { status: true } });
    if (!current) return NextResponse.json({ error: "Profile not found" }, { status: 404 });
    if (current.status === "Void") return NextResponse.json({ error: "A voided company cannot be changed" }, { status: 400 });

    const parsed = parseCompanyInput(body, true);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const data: Record<string, unknown> = { ...parsed.data };

    if (body.status !== undefined) {
      if (!STATUSES.includes(body.status)) return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      data.status = body.status;
    }

    if (typeof data.companyName === "string") {
      const existing = await prisma.companyProfile.findUnique({ where: { companyName: data.companyName } });
      if (existing && existing.id !== id) return NextResponse.json({ error: "Company Name already exists" }, { status: 400 });
    }

    const updated = await prisma.companyProfile.update({ where: { id }, data });
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("PATCH /api/profiles/company/[id] failed:", error);
    return NextResponse.json({ error: "Failed to update company profile" }, { status: 500 });
  }
}
