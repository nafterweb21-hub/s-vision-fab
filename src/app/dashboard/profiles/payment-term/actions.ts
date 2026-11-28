"use server";

import { revalidatePath } from "next/cache";
import {
  getPaymentTerms,
  createPaymentTerm,
  updatePaymentTerm,
  setDefaultPaymentTerm,
  voidPaymentTerm,
} from "@/lib/payment-terms";

export async function getPaymentTermItems() {
  try {
    const data = await getPaymentTerms();
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to get payment terms" };
  }
}

export async function createPaymentTermItem(formData: FormData) {
  try {
    const name = formData.get("name")?.toString().trim();
    const daysStr = formData.get("days")?.toString().trim();
    const remark = formData.get("remark")?.toString().trim();

    if (!name) return { success: false, error: "Term is required" };
    if (!daysStr) return { success: false, error: "Day is required" };

    const days = parseInt(daysStr, 10);
    if (isNaN(days)) return { success: false, error: "Day must be a valid number" };

    const data = await createPaymentTerm({ name, days, remark });
    revalidatePath("/dashboard/profiles/payment-term");
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to create payment term" };
  }
}

export async function updatePaymentTermItem(id: string, formData: FormData) {
  try {
    const daysStr = formData.get("days")?.toString().trim();
    const remark = formData.get("remark")?.toString().trim();
    
    // name is not updatable according to requirements
    const updates: { remark?: string; days?: number } = { remark };
    
    if (daysStr) {
      const days = parseInt(daysStr, 10);
      if (!isNaN(days)) {
        updates.days = days;
      }
    }

    const data = await updatePaymentTerm(id, updates);
    revalidatePath("/dashboard/profiles/payment-term");
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to update payment term" };
  }
}

export async function togglePaymentTermStatus(id: string) {
  try {
    const item = (await getPaymentTerms()).find((i) => i.id === id);
    if (!item) throw new Error("Not found");
    if (item.status === "Void") throw new Error("A voided payment term cannot be re-activated");

    const newStatus = item.status === "Active" ? "Inactive" : "Active";
    const data = await updatePaymentTerm(id, { status: newStatus });
    revalidatePath("/dashboard/profiles/payment-term");
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to toggle status" };
  }
}

export async function setDefaultPaymentTermItem(id: string, isDefault: boolean) {
  try {
    const data = await setDefaultPaymentTerm(id, isDefault);
    revalidatePath("/dashboard/profiles/payment-term");
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to update default payment term" };
  }
}

export async function voidPaymentTermItem(id: string) {
  try {
    const data = await voidPaymentTerm(id);
    revalidatePath("/dashboard/profiles/payment-term");
    return { success: true, data };
  } catch (error) {
    return { success: false, error: (error as Error).message || "Failed to void payment term" };
  }
}
