// Approval Level Profile (docs/spec/profiles.md §3): value bands per PO module, each with approvers.
// po-approval-logic reads these, matching level by the "first" / "second" in `actionButton`, so the
// rules below keep that lookup unambiguous: fixed level names, one Active band per module + level,
// and a Second Level that starts above the First Level's ceiling.

import { prisma } from "@/lib/prisma";
import { APPROVAL_LEVELS, APPROVAL_MODULES } from "@/lib/approval-level-options";

export { APPROVAL_LEVELS, APPROVAL_MODULES };

export type ApprovalBand = {
  id: string;
  module: string;
  actionButton: string | null;
  minRange: number | null;
  maxRange: number | null;
  status: string;
  approvers: { id: string; userId: string; status: string; user: { id: string; name: string; email: string; isActive: boolean } }[];
};

export type ApprovalUser = { id: string; name: string; email: string };

export async function getApprovalBands(): Promise<ApprovalBand[]> {
  const rows = await prisma.approvalLevelProfile.findMany({
    include: { approvers: { include: { user: { select: { id: true, name: true, email: true, isActive: true } } }, orderBy: { createdAt: "asc" } } },
    orderBy: [{ module: "asc" }, { minRange: "asc" }],
  });
  return rows.map((p) => ({
    id: p.id,
    module: p.module,
    actionButton: p.actionButton,
    minRange: p.minRange != null ? Number(p.minRange) : null,
    maxRange: p.maxRange != null ? Number(p.maxRange) : null,
    status: p.status,
    approvers: p.approvers.map((a) => ({
      id: a.id,
      userId: a.userId,
      status: a.status,
      user: { id: a.user.id, name: a.user.name || a.user.email, email: a.user.email, isActive: a.user.isActive },
    })),
  }));
}

export async function getApprovalBand(id: string): Promise<ApprovalBand | null> {
  return (await getApprovalBands()).find((b) => b.id === id) ?? null;
}

/** Users who can be picked as approvers. */
export async function getApprovalUsers(): Promise<ApprovalUser[]> {
  const rows = await prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } });
  return rows.map((u) => ({ id: u.id, name: u.name || u.email, email: u.email }));
}

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const money = (v: unknown): number | null | "bad" => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return "bad";
  return Math.round(n * 100) / 100;
};

const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

/**
 * Checks a band against the other Active bands of its module. Used on save and on re-activation.
 */
async function checkAgainstSiblings(band: { id?: string; module: string; actionButton: string; minRange: number | null; maxRange: number | null }): Promise<string | null> {
  const siblings = await prisma.approvalLevelProfile.findMany({
    where: { module: band.module, status: "Active", ...(band.id ? { NOT: { id: band.id } } : {}) },
    select: { actionButton: true, minRange: true, maxRange: true },
  });

  if (siblings.some((s) => s.actionButton === band.actionButton)) {
    return `${band.module} already has an Active ${band.actionButton} band. Deactivate it first.`;
  }

  const other = siblings.find((s) => s.actionButton !== band.actionButton && (APPROVAL_LEVELS as readonly string[]).includes(s.actionButton ?? ""));
  if (other) {
    const first = band.actionButton === "First Level" ? band : { minRange: other.minRange != null ? Number(other.minRange) : null, maxRange: other.maxRange != null ? Number(other.maxRange) : null };
    const second = band.actionButton === "Second Level" ? band : { minRange: other.minRange != null ? Number(other.minRange) : null, maxRange: other.maxRange != null ? Number(other.maxRange) : null };
    if (first.maxRange != null && second.minRange != null && second.minRange <= first.maxRange) {
      return `Second Level must start above the First Level ceiling (${fmt(first.maxRange)}); it starts at ${fmt(second.minRange)}.`;
    }
  }
  return null;
}

export async function saveApprovalBand(body: Record<string, unknown>, id?: string): Promise<Result<{ id: string }>> {
  if (id) {
    const current = await prisma.approvalLevelProfile.findUnique({ where: { id }, select: { status: true } });
    if (!current) return { ok: false, error: "Approval band not found." };
    if (current.status === "Void") return { ok: false, error: "A voided band cannot be changed." };
  }

  const moduleName = String(body.module ?? "");
  if (!(APPROVAL_MODULES as readonly string[]).includes(moduleName)) return { ok: false, error: "Select a valid Module." };
  const actionButton = String(body.actionButton ?? "");
  if (!(APPROVAL_LEVELS as readonly string[]).includes(actionButton)) return { ok: false, error: "Select First Level or Second Level." };

  const minRange = money(body.minRange);
  const maxRange = money(body.maxRange);
  if (minRange === "bad" || maxRange === "bad") return { ok: false, error: "Ranges must be numbers of 0 or more." };
  if (minRange != null && maxRange != null && minRange > maxRange) return { ok: false, error: "Min Range cannot exceed Max Range." };

  const rawApprovers = Array.isArray(body.approvers) ? body.approvers : [];
  const approvers = rawApprovers.map((a) => ({
    userId: String((a as { userId?: unknown }).userId ?? ""),
    status: (a as { status?: unknown }).status === "Inactive" ? "Inactive" : "Active",
  }));
  if (approvers.length === 0 || approvers.some((a) => !a.userId)) return { ok: false, error: "Assign at least one Approval Person." };
  if (new Set(approvers.map((a) => a.userId)).size !== approvers.length) return { ok: false, error: "Each Approval Person can appear only once in a band." };
  if (!approvers.some((a) => a.status === "Active")) return { ok: false, error: "At least one approver must be Active." };
  const found = await prisma.user.count({ where: { id: { in: approvers.map((a) => a.userId) } } });
  if (found !== approvers.length) return { ok: false, error: "One of the selected approvers no longer exists." };

  // A new band starts Active; an edited band keeps its status (changed from the list).
  const status = id ? (await prisma.approvalLevelProfile.findUnique({ where: { id }, select: { status: true } }))!.status : "Active";
  if (status === "Active") {
    const clash = await checkAgainstSiblings({ id, module: moduleName, actionButton, minRange, maxRange });
    if (clash) return { ok: false, error: clash };
  }

  const fields = { module: moduleName, actionButton, minRange, maxRange };
  const saved = id
    ? await prisma.$transaction(async (tx) => {
        await tx.approvalPerson.deleteMany({ where: { approvalLevelProfileId: id } });
        return tx.approvalLevelProfile.update({ where: { id }, data: { ...fields, approvers: { create: approvers } } });
      })
    : await prisma.approvalLevelProfile.create({ data: { ...fields, status, approvers: { create: approvers } } });

  return { ok: true, data: { id: saved.id } };
}

/** Active ⇄ Inactive, or Void. Re-activating re-runs the sibling checks. */
export async function setApprovalBandStatus(id: string, status: string): Promise<Result> {
  if (!["Active", "Inactive", "Void"].includes(status)) return { ok: false, error: "Invalid status." };
  const band = await prisma.approvalLevelProfile.findUnique({ where: { id } });
  if (!band) return { ok: false, error: "Approval band not found." };
  if (band.status === "Void") return { ok: false, error: "A voided band cannot be changed." };

  if (status === "Active" && band.status !== "Active") {
    if (!band.actionButton || !(APPROVAL_LEVELS as readonly string[]).includes(band.actionButton)) {
      return { ok: false, error: "Edit this band and pick First Level or Second Level before activating it." };
    }
    const clash = await checkAgainstSiblings({
      id,
      module: band.module,
      actionButton: band.actionButton,
      minRange: band.minRange != null ? Number(band.minRange) : null,
      maxRange: band.maxRange != null ? Number(band.maxRange) : null,
    });
    if (clash) return { ok: false, error: clash };
  }

  await prisma.approvalLevelProfile.update({ where: { id }, data: { status } });
  return { ok: true };
}
