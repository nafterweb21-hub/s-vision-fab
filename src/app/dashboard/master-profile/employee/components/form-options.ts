import { getDesignationProfiles } from "@/lib/designation-profiles";
import { getActiveRoleProfiles } from "@/lib/roles.actions";

/** Active designations and roles for the employee form. */
export async function getEmployeeFormOptions() {
  const [designations, roles] = await Promise.all([getDesignationProfiles(), getActiveRoleProfiles()]);
  return {
    designations: designations
      .filter((d) => d.status === "Active")
      .map((d) => ({ id: d.id, designation: d.designation }))
      .sort((a, b) => a.designation.localeCompare(b.designation)),
    roles,
  };
}
