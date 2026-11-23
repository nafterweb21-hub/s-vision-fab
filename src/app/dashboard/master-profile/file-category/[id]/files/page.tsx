import { notFound } from "next/navigation";
import { getFileCategory, getFileProfiles } from "@/lib/file-categories";
import FileLibrary from "./FileLibrary";

export const dynamic = "force-dynamic";

export default async function FileCategoryFilesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [category, files] = await Promise.all([getFileCategory(id), getFileProfiles(id)]);
  if (!category) notFound();
  return (
    <FileLibrary
      category={{ id: category.id, name: category.name, status: category.status }}
      files={files.map((f) => ({
        id: f.id,
        fileName: f.fileName,
        fileType: f.fileType,
        fileSize: f.fileSize,
        fileUrl: f.fileUrl,
        workOrderNo: f.workOrderNo,
        createdAt: f.createdAt.toISOString(),
      }))}
    />
  );
}
