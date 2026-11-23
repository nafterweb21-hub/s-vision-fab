// ──────────────────────────────────────────────────────────────────────────────
// Routing process gating (pure — safe to import from both server and client)
//
// Two independent gates decide whether an operator may see / scan a routing
// process in the Production Terminal:
//
//   1. SEQUENCE gate — processes run strictly serial across the WHOLE work order,
//      ordered by (in-process sn, routing sequence). Only the earliest
//      not-yet-completed process ("current step") is available; every process
//      after it is "locked" (future) and hidden from everyone. Already-completed
//      processes are neither locked nor available.
//
//   2. DESIGNATION gate — each sub process (ProcessProfile) may be restricted to one
//      or more designations. An operator may only see/run a process that allows
//      their designation (Employee.designation, matched by name). A process with
//      NO designations configured is open to everyone.
//
// A process is VISIBLE in the scan-in dropdown when the operator's designation is
// permitted AND the process is the current step.
// ──────────────────────────────────────────────────────────────────────────────

export type GateRow = {
  id: string;
  inProcessSn: number;
  sequence: number;
  status: string;
  mainProcessId: string | null;
  /** Designation names allowed on this row's sub process. Empty = open to all. */
  allowedDesignations: string[];
  /**
   * Stage QC: false while this (completed) step still awaits QC approval on a work order with
   * Stage QC ON. Such a step holds the serial front, so the next step stays locked. Omitted = cleared.
   */
  qcCleared?: boolean;
};

export type GatedRow = GateRow & {
  completed: boolean;
  available: boolean; // the single current step (serial front)
  locked: boolean; // a future step, blocked until earlier ones complete
  permitted: boolean; // operator's designation may run this process
  visible: boolean; // should appear in the scan-in dropdown for this operator
  awaitingQc: boolean; // completed, but Stage QC has not approved it yet (blocks the next step)
};

type StageQcSheet = { timeOut: string | Date | null; completedQty: unknown; qcStatus: string | null };

/**
 * Has this step passed Stage QC? Always true when the work order has Stage QC OFF or the step is not
 * completed yet. Otherwise every finished session that produced pieces must be QC-Approved.
 */
export function isStageQcCleared(stageQc: boolean, status: string, sheets: StageQcSheet[]): boolean {
  if (!stageQc || status !== "Completed") return true;
  return sheets
    .filter((t) => t.timeOut != null && Number(t.completedQty ?? 0) > 0)
    .every((t) => t.qcStatus === "Approved");
}

/** Serial order across the whole work order. */
function serialCompare(a: GateRow, b: GateRow): number {
  if (a.inProcessSn !== b.inProcessSn) return a.inProcessSn - b.inProcessSn;
  return a.sequence - b.sequence;
}

const normDesignation = (s: string) => s.trim().toLowerCase();

/** Employee.designation stores the designation's name, so the match is by name (case/space-insensitive). */
export function isDesignationPermitted(
  allowedDesignations: string[] | undefined,
  designation: string | null | undefined,
): boolean {
  if (!allowedDesignations || allowedDesignations.length === 0) return true; // unmapped = open
  if (!designation || !designation.trim()) return false;
  const mine = normDesignation(designation);
  return allowedDesignations.some((d) => normDesignation(d) === mine);
}

export function computeGating(
  rows: GateRow[],
  designation: string | null | undefined,
): GatedRow[] {
  const ordered = [...rows].sort(serialCompare);
  // The current step is the earliest process (serial order) not yet completed — or completed but
  // still awaiting Stage QC, which blocks everything after it.
  const frontId =
    ordered.find((r) => r.status !== "Completed" || r.qcCleared === false)?.id ?? null;

  return ordered.map((r) => {
    const completed = r.status === "Completed";
    const available = !completed && r.id === frontId;
    const locked = !completed && !available;
    const permitted = isDesignationPermitted(r.allowedDesignations, designation);
    const visible = permitted && available;
    const awaitingQc = completed && r.qcCleared === false;
    return { ...r, completed, available, locked, permitted, visible, awaitingQc };
  });
}
