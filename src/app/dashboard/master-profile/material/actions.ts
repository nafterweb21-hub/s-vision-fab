"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/authz";
import {
  getMaterials,
  getMaterialById,
  createMaterial,
  updateMaterial,
  voidMaterial,
  getCategories,
  createCategory,
} from "@/lib/materials";

const PATH = "/dashboard/master-profile/material";
const msg = (error: unknown, fallback: string) => (error instanceof Error && error.message) || fallback;

export async function getMaterialProfiles() {
  try {
    const materials = await getMaterials();
    return { success: true, data: materials };
  } catch (error) {
    console.error("Error fetching materials:", error);
    return { success: false, error: "Failed to fetch materials." };
  }
}

export async function getMaterialDetail(id: string) {
  try {
    const material = await getMaterialById(decodeURIComponent(id));
    if (!material) return { success: false, error: "Material not found." };
    return { success: true, data: material };
  } catch (error) {
    console.error("Error fetching material detail:", error);
    return { success: false, error: "Failed to fetch material details." };
  }
}

export async function createMaterialProfile(data: {
  partNo?: string;
  description: string;
  shape: string;
  size?: string;
  categoryId: string;
  remark?: string;
  imageUrl?: string | null;
}) {
  try {
    const newMaterial = await createMaterial(data);
    revalidatePath(PATH);
    return { success: true, data: newMaterial };
  } catch (error) {
    console.error("Error creating material:", error);
    return { success: false, error: msg(error, "Failed to create material.") };
  }
}

export async function updateMaterialProfile(
  id: string,
  data: {
    shape: string;
    size?: string;
    categoryId: string;
    remark?: string;
    imageUrl?: string | null;
  }
) {
  try {
    const updated = await updateMaterial(id, data);
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error updating material:", error);
    return { success: false, error: msg(error, "Failed to update material.") };
  }
}

export async function toggleMaterialStatus(id: string) {
  try {
    const material = await getMaterialById(id);
    if (!material) return { success: false, error: "Material not found." };
    if (material.status === "Void") return { success: false, error: "A voided material cannot be re-activated." };

    const updated = await updateMaterial(id, { status: material.status === "Active" ? "Inactive" : "Active" });
    revalidatePath(PATH);
    return { success: true, data: updated };
  } catch (error) {
    console.error("Error toggling material status:", error);
    return { success: false, error: msg(error, "Failed to update status.") };
  }
}

export async function voidMaterialProfile(id: string) {
  // Server actions post to whatever page invoked them, so `proxy.ts` only ever
  // checked view on that page. Inventory calls this too — enforce the real
  // permission here rather than trusting the caller's route. Voiding replaces
  // delete, so it keeps the delete permission.
  const { error } = await requirePermission("MATERIAL_PROFILE", "d");
  if (error) return { success: false, error: "You do not have permission to void materials." };

  try {
    const data = await voidMaterial(id);
    revalidatePath(PATH);
    revalidatePath("/dashboard/inventory");
    return { success: true, data };
  } catch (error) {
    console.error("Error voiding material:", error);
    return { success: false, error: msg(error, "Failed to void material.") };
  }
}

export async function getMaterialCategories() {
  try {
    const categories = await getCategories();
    return { success: true, data: categories };
  } catch (error) {
    console.error("Error fetching categories:", error);
    return { success: false, error: "Failed to fetch categories." };
  }
}

export async function createMaterialCategory(data: { name: string; description?: string }) {
  try {
    const newCategory = await createCategory(data);
    revalidatePath(PATH);
    return { success: true, data: newCategory };
  } catch (error) {
    console.error("Error creating category:", error);
    return { success: false, error: msg(error, "Failed to create category.") };
  }
}
