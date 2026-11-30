import { redirect } from "next/navigation";

/** Old edit URL (still linked from Inventory bookmarks) — the form now lives on the list page. */
export default async function LegacyMaterialEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/dashboard/master-profile/material?edit=${encodeURIComponent(decodeURIComponent(id))}`);
}
