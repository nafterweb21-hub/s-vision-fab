import { notFound } from "next/navigation";
import { getDesignationProfileById } from "@/lib/designation-profiles";
import DesignationForm from "../../components/DesignationForm";

export const dynamic = "force-dynamic";

export default async function EditDesignationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getDesignationProfileById(id);
  if (!d) notFound();
  return (
    <DesignationForm
      item={{
        id: d.id,
        designation: d.designation,
        remark: d.remark,
        status: d.status,
        voided: d.isDeleted,
        createdBy: d.createdBy,
        updatedBy: d.updatedBy,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      }}
    />
  );
}
