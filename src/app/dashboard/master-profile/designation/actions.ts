"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import {
  createDesignationProfile,
  getDesignationListRows,
  getDesignationProfiles,
  toggleDesignationStatus,
  updateDesignationRemark,
  voidDesignationProfile,
} from "@/lib/designation-profiles";

const PATH = "/dashboard/master-profile/designation";
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Who to record in createdBy / updatedBy (was hard-coded "Admin"). */
async function actor() {
  const session = await auth();
  return session?.user?.name || session?.user?.email || undefined;
}

/** Non-voided designations. Shape unchanged: used by other screens. */
export async function getDesignationProfileItems() {
  try {
    const data = await getDesignationProfiles();
    return { success: true, data };
  } catch (error) {
    return { success: false, error: errMsg(error, "Failed to get designation profiles") };
  }
}

export async function getDesignationListItems() {
  try {
    return { success: true as const, data: await getDesignationListRows() };
  } catch (error) {
    return { success: false as const, error: errMsg(error, "Failed to load designations") };
  }
}

export async function createDesignationProfileItem(input: { designation: string; remark?: string }) {
  try {
    const data = await createDesignationProfile({ ...input, createdBy: await actor() });
    revalidatePath(PATH);
    return { success: true as const, id: data.id };
  } catch (error) {
    return { success: false as const, error: errMsg(error, "Failed to create designation") };
  }
}

export async function updateDesignationProfileItem(id: string, input: { remark?: string }) {
  try {
    await updateDesignationRemark(id, input.remark, await actor());
    revalidatePath(PATH);
    return { success: true as const };
  } catch (error) {
    return { success: false as const, error: errMsg(error, "Failed to update designation") };
  }
}

export async function toggleDesignationProfileStatus(id: string) {
  try {
    const row = await toggleDesignationStatus(id, await actor());
    revalidatePath(PATH);
    return { success: true as const, status: row.status };
  } catch (error) {
    return { success: false as const, error: errMsg(error, "Failed to change status") };
  }
}

export async function voidDesignationProfileItem(id: string) {
  try {
    await voidDesignationProfile(id, await actor());
    revalidatePath(PATH);
    return { success: true as const };
  } catch (error) {
    return { success: false as const, error: errMsg(error, "Failed to void designation") };
  }
}
