"use server";

import { revalidatePath } from "next/cache";
import {
  createFileCategory,
  deleteFileProfile,
  getFileCategories,
  getFileProfiles,
  saveFileProfile,
  setFileCategoryStatus,
  updateFileCategoryRemark,
} from "@/lib/file-categories";

const BASE = "/dashboard/master-profile/file-category";
const msg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Used by the Work Order files panel; returns every category with its status. */
export async function getFileCategoriesList() {
  try {
    return { success: true, data: await getFileCategories() };
  } catch (error) {
    console.error("Error fetching file categories:", error);
    return { success: false, error: "Failed to fetch file categories." };
  }
}

export async function createFileCategoryProfile(data: { name: string; remark?: string }) {
  try {
    const created = await createFileCategory(data);
    revalidatePath(BASE);
    return { success: true, data: created };
  } catch (error) {
    return { success: false, error: msg(error, "Failed to create file category.") };
  }
}

export async function updateFileCategoryProfile(id: string, data: { remark?: string }) {
  try {
    const updated = await updateFileCategoryRemark(id, data.remark);
    revalidatePath(BASE);
    return { success: true, data: updated };
  } catch (error) {
    return { success: false, error: msg(error, "Failed to update file category.") };
  }
}

/** Active / Inactive / Void. There is no delete: files cascade on category delete. */
export async function setFileCategoryStatusAction(id: string, status: string) {
  try {
    await setFileCategoryStatus(id, status);
    revalidatePath(BASE);
    return { success: true };
  } catch (error) {
    return { success: false, error: msg(error, "Failed to change status.") };
  }
}

export async function getFileProfilesList(categoryId: string) {
  try {
    return { success: true, data: await getFileProfiles(categoryId) };
  } catch (error) {
    console.error("Error fetching file profiles:", error);
    return { success: false, error: "Failed to fetch file profiles." };
  }
}

export async function createFileProfile(data: { fileCategoryId: string; fileName: string; fileType: string; fileSize: number; fileUrl: string }) {
  try {
    const created = await saveFileProfile(data);
    revalidatePath(`${BASE}/${data.fileCategoryId}/files`);
    return { success: true, data: created };
  } catch (error) {
    return { success: false, error: msg(error, "Failed to save file.") };
  }
}

export async function deleteFileProfileAction(id: string, categoryId: string) {
  try {
    await deleteFileProfile(id);
    revalidatePath(`${BASE}/${categoryId}/files`);
    return { success: true };
  } catch (error) {
    return { success: false, error: msg(error, "Failed to remove file.") };
  }
}
