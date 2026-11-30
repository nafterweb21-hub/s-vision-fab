import { redirect } from "next/navigation";

/** Duplicate of the Material Type Profile; kept as a redirect for old links and bookmarks. */
export default function LegacyMaterialTypesPage() {
  redirect("/dashboard/master-profile/material-type");
}
