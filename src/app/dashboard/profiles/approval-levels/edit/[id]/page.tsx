import { notFound, redirect } from "next/navigation";
import { getApprovalBand, getApprovalUsers } from "@/lib/approval-levels";
import ApprovalLevelForm from "../../components/ApprovalLevelForm";
import { APPROVAL_BASE } from "../../components/approval-shared";

export const dynamic = "force-dynamic";

export default async function EditApprovalLevelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [band, users] = await Promise.all([getApprovalBand(id), getApprovalUsers()]);
  if (!band) notFound();
  if (band.status === "Void") redirect(APPROVAL_BASE); // voided bands are read-only
  return <ApprovalLevelForm users={users} band={band} />;
}
