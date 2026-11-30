import { redirect } from "next/navigation";

/** Duplicate of the Finished Good Profile; kept as a redirect for old links and bookmarks. */
export default function LegacyFinishedGoodPage() {
  redirect("/dashboard/profiles/finished-good");
}
