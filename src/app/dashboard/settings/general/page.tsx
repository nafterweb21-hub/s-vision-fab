import { redirect } from "next/navigation";

/** Printout settings moved to per-team pages (Operations, Purchase, Finance). */
export default function GeneralSettingsMoved() {
  redirect("/dashboard/settings/finance");
}
