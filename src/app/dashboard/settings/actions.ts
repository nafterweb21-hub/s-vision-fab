"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/authz";
import {
  PRINT_SCOPES,
  PRINT_SCOPE_MODULE,
  savePrintSetting,
  type PrintScope,
  type PrintSettingInput,
} from "@/lib/print-settings";

export async function updatePrintSetting(scope: PrintScope, data: PrintSettingInput) {
  if (!PRINT_SCOPES.includes(scope)) {
    return { success: false as const, error: "Unknown settings scope." };
  }
  const { error } = await requirePermission(PRINT_SCOPE_MODULE[scope], "e");
  if (error) {
    return { success: false as const, error: "You do not have permission to change these settings." };
  }
  if (data.enableDirectorName && !(data.directorName || "").trim()) {
    return { success: false as const, error: "Enter the director name or untick the checkbox." };
  }
  try {
    await savePrintSetting(scope, data);
    revalidatePath(`/dashboard/settings/${scope}`);
    return { success: true as const };
  } catch (err) {
    return { success: false as const, error: err instanceof Error ? err.message : "Failed to save settings." };
  }
}
