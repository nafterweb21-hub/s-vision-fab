import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseCompanyInput } from "@/lib/company-profile";

export async function GET() {
  try {
    const profiles = await prisma.companyProfile.findMany({ orderBy: { companyName: "asc" } });
    return NextResponse.json(profiles);
  } catch (error) {
    console.error("GET /api/profiles/company failed:", error);
    return NextResponse.json({ error: "Failed to fetch company profiles" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const parsed = parseCompanyInput(await req.json(), false);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const data = parsed.data;

    const existing = await prisma.companyProfile.findUnique({ where: { companyName: data.companyName! } });
    if (existing) return NextResponse.json({ error: "Company Name already exists" }, { status: 400 });

    const created = await prisma.companyProfile.create({
      data: {
        companyName: data.companyName!,
        address: data.address!,
        phoneNo: data.phoneNo!,
        faxNo: data.faxNo!,
        gstRegistrationNo: data.gstRegistrationNo!,
        uploadUrl: data.uploadUrl!,
        logoName: data.logoName!,
        footerName: data.footerName!,
        email: data.email ?? null,
        website: data.website ?? null,
        rocNo: data.rocNo ?? null,
        msmeNo: data.msmeNo ?? null,
        allowPoForWo: data.allowPoForWo ?? false,
        as9100RequirementNote: data.as9100RequirementNote ?? false,
        sezTaxRate: data.sezTaxRate ?? 0,
        status: "Active",
      },
    });

    return NextResponse.json({ success: true, data: created });
  } catch (error) {
    console.error("POST /api/profiles/company failed:", error);
    return NextResponse.json({ error: "Failed to create company profile" }, { status: 500 });
  }
}
