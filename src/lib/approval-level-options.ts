// Client-safe constants for Approval Level Profile (no Prisma import).
export const APPROVAL_MODULES = ["Purchase Order - Material", "Purchase Order - Subcon"] as const;
export const APPROVAL_LEVELS = ["First Level", "Second Level"] as const;
/** Used by po-approval-rules when a module has no First Level ceiling configured. */
export { DEFAULT_FIRST_LEVEL_CEILING } from "@/lib/po-approval-rules";
