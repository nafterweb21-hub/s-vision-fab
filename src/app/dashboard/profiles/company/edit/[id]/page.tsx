import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import CompanyProfileForm from "../../components/CompanyProfileForm";
import { COMPANY_BASE } from "../../components/company-shared";

export const dynamic = "force-dynamic";

export default async function EditCompanyProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await prisma.companyProfile.findUnique({ where: { id } });
  if (!profile) notFound();
  if (profile.status === "Void") redirect(COMPANY_BASE); // voided companies are read-only

  const { createdAt, updatedAt, ...rest } = profile;
  void createdAt;
  void updatedAt;
  return <CompanyProfileForm initialData={{ ...rest, sezTaxRate: Number(profile.sezTaxRate) }} />;
}
