import { notFound, redirect } from "next/navigation";
import { getFileCategory } from "@/lib/file-categories";
import FileCategoryForm from "../components/FileCategoryForm";
import { FILE_CATEGORY_BASE } from "../components/file-category-shared";

export const dynamic = "force-dynamic";

export default async function EditFileCategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const category = await getFileCategory(id);
  if (!category) notFound();
  if (category.status === "Void") redirect(`${FILE_CATEGORY_BASE}/${id}/files`); // voided: read-only
  return <FileCategoryForm category={{ id: category.id, name: category.name, remark: category.remark, status: category.status }} />;
}
