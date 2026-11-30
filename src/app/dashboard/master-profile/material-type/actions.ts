"use server";

import { revalidatePath } from "next/cache";
import { getMaterialTypes, createMaterialType, updateMaterialType, voidMaterialType } from "@/lib/material-types";

const PATH = "/dashboard/master-profile/material-type";
const msg = (error: unknown, fallback: string) => (error instanceof Error && error.message) || fallback;

export async function getMaterialTypesList() {
  try {
    const data = await getMaterialTypes();
    return { success: true, data };
  } catch (error) {
    console.error("Error fetching material types:", error);
    return { success: false, error: "Failed to fetch material types." };
  }
}

export async function createMaterialTypeProfile(data: { type: string; remark?: string; status?: string }) {
  try {
    const newItem = await createMaterialType(data);
    revalidatePath(PATH);
    return { success: true, data: newItem };
  } catch (error) {
    console.error("Error creating material type:", error);
    return { success: false, error: msg(error, "Failed to create material type.") };
  }
}

export async function updateMaterialTypeProfile(id: string, data: { remark?: string; status?: string }) {
  try {
    const updated = await updateMaterialType(id, data);
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error updating material type:", error);
    return { success: false, error: msg(error, "Failed to update material type.") };
  }
}

export async function toggleMaterialTypeStatus(id: string, current: string) {
  try {
    const updated = await updateMaterialType(id, { status: current === "Active" ? "Inactive" : "Active" });
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error toggling material type status:", error);
    return { success: false, error: msg(error, "Failed to update status.") };
  }
}

export async function voidMaterialTypeProfile(id: string) {
  try {
    const data = await voidMaterialType(id);
    revalidatePath(PATH);
    return { success: true, data };
  } catch (error) {
    console.error("Error voiding material type:", error);
    return { success: false, error: msg(error, "Failed to void material type.") };
  }
}
