"use server";

import { revalidatePath } from "next/cache";
import {
  getTermsConditions,
  getTermsCondition,
  createTermsCondition,
  updateTermsCondition,
  voidTermsCondition,
} from "@/lib/terms-condition";

const PATH = "/dashboard/master-profile/terms-condition";
const msg = (error: unknown, fallback: string) => (error instanceof Error && error.message) || fallback;

export async function getTermsConditionsList() {
  try {
    const data = await getTermsConditions();
    return { success: true, data };
  } catch (error) {
    console.error("Error fetching terms and conditions:", error);
    return { success: false, error: "Failed to fetch terms and conditions." };
  }
}

export async function createTermsConditionProfile(data: { name: string; content: string; remark?: string }) {
  try {
    const newItem = await createTermsCondition(data);
    revalidatePath(PATH);
    return { success: true, data: newItem };
  } catch (error) {
    console.error("Error creating terms and condition:", error);
    return { success: false, error: msg(error, "Failed to create profile.") };
  }
}

export async function updateTermsConditionProfile(id: string, data: { content?: string; remark?: string; status?: string }) {
  try {
    const updated = await updateTermsCondition(id, data);
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error updating terms and condition:", error);
    return { success: false, error: msg(error, "Failed to update profile.") };
  }
}

export async function toggleTermsConditionStatus(id: string) {
  try {
    const item = await getTermsCondition(id);
    if (!item) return { success: false, error: "Profile not found." };
    if (item.status === "Void") return { success: false, error: "A voided profile cannot be re-activated." };

    const updated = await updateTermsCondition(id, { status: item.status === "Active" ? "Inactive" : "Active" });
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error toggling status:", error);
    return { success: false, error: msg(error, "Failed to update status.") };
  }
}

export async function voidTermsConditionProfile(id: string) {
  try {
    const data = await voidTermsCondition(id);
    revalidatePath(PATH);
    return { success: true, data };
  } catch (error) {
    console.error("Error voiding terms and condition:", error);
    return { success: false, error: msg(error, "Failed to void profile.") };
  }
}
