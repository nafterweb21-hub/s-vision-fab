"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { AlertTriangle, ArrowDown, Ban, ChevronDown, KeyRound, Pencil, Plus, Power, UserRound } from "lucide-react";
import { Badge, Card, EmptyState, InitialsAvatar, StatusBadge, buttonClass } from "@/components/form-ui";
import { customConfirm } from "@/lib/customConfirm";
import { APPROVAL_LEVELS, APPROVAL_MODULES, DEFAULT_FIRST_LEVEL_CEILING } from "@/lib/approval-level-options";
import type { ApprovalBand } from "@/lib/approval-levels";
import { APPROVAL_BASE, ApprovalBreadcrumb, fmtMoney, rangeLabel } from "./approval-shared";

export default function ApprovalLevelList({ bands }: { bands: ApprovalBand[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showVoided, setShowVoided] = useState(false);

  const live = bands.filter((b) => b.status !== "Void");
  const voided = bands.filter((b) => b.status === "Void");

  const setStatus = async (b: ApprovalBand, status: string, done: string) => {
    setBusyId(b.id);
    try {
      const res = await fetch(`/api/profiles/approval-levels/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to change status.");
      toast.success(done);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change status.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = async (b: ApprovalBand) => {
    const next = b.status === "Active" ? "Inactive" : "Active";
    if (next === "Inactive" && !(await customConfirm(`Deactivate ${b.module} – ${b.actionButton ?? "band"}? New POs stop using it right away.`))) return;
    void setStatus(b, next, `${b.actionButton ?? "Band"} is now ${next}.`);
  };
  const voidBand = async (b: ApprovalBand) => {
    if (!(await customConfirm(`Void ${b.module} – ${b.actionButton ?? "band"}? Voided bands are kept for audit and cannot be restored.`))) return;
    void setStatus(b, "Void", "Band voided.");
  };

  const addButton = (
    <Link href={`${APPROVAL_BASE}/create`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Band
    </Link>
  );

  // Modules in spec order, then any legacy module names found in the data.
  const modules = [...APPROVAL_MODULES, ...Array.from(new Set(live.map((b) => b.module))).filter((m) => !(APPROVAL_MODULES as readonly string[]).includes(m))];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <KeyRound size={18} />
          </span>
          <div className="min-w-0">
            <ApprovalBreadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Approval Level Profile</h1>
            <p className="text-xs text-slate-500">
              Value bands and approvers for Purchase Orders. Amounts are in base currency; above the First Level ceiling, both levels must approve in turn.
            </p>
          </div>
        </div>
        {addButton}
      </div>

      {live.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState icon={KeyRound} title="No approval bands yet." description="Add a First Level band for each PO module, and a Second Level band for larger orders." action={addButton} />
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {modules.map((m) => (
            <ModuleCard key={m} module={m} bands={live.filter((b) => b.module === m)} busyId={busyId} onToggle={toggle} onVoid={voidBand} />
          ))}
        </div>
      )}

      {voided.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowVoided((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13px] font-medium text-slate-600 hover:bg-slate-50"
            aria-expanded={showVoided}
          >
            <span>
              Voided bands <span className="ml-1 text-[11px] font-normal text-slate-400">{voided.length} kept for audit</span>
            </span>
            <ChevronDown size={14} className={`text-slate-400 transition-transform ${showVoided ? "rotate-180" : ""}`} />
          </button>
          {showVoided && (
            <div className="overflow-x-auto border-t border-slate-100">
              <table className="w-full whitespace-nowrap text-left text-[13px]">
                <thead>
                  <tr className="bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="py-2 pl-4 pr-3 font-medium">Module</th>
                    <th className="px-3 py-2 font-medium">Level</th>
                    <th className="px-3 py-2 font-medium">Range</th>
                    <th className="px-4 py-2 font-medium">Approvers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-500">
                  {voided.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2 pl-4 pr-3">{b.module}</td>
                      <td className="px-3 py-2">{b.actionButton ?? "—"}</td>
                      <td className="px-3 py-2 font-mono text-xs">{rangeLabel(b.minRange, b.maxRange)}</td>
                      <td className="px-4 py-2 text-xs">{b.approvers.map((a) => a.user.name).join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ModuleCard({
  module,
  bands,
  busyId,
  onToggle,
  onVoid,
}: {
  module: string;
  bands: ApprovalBand[];
  busyId: string | null;
  onToggle: (b: ApprovalBand) => void;
  onVoid: (b: ApprovalBand) => void;
}) {
  const active = bands.filter((b) => b.status === "Active");
  const first = active.find((b) => b.actionButton === "First Level");
  const second = active.find((b) => b.actionButton === "Second Level");
  const ordered = [
    ...APPROVAL_LEVELS.flatMap((lvl) => bands.filter((b) => b.actionButton === lvl)),
    ...bands.filter((b) => !(APPROVAL_LEVELS as readonly string[]).includes(b.actionButton ?? "")),
  ];

  const warnings: string[] = [];
  if (!first) warnings.push("No Active First Level band, so POs in this module have no first-tier approvers.");
  if (first && first.maxRange == null && second) warnings.push(`First Level has no Max Range, so the default ceiling of ${fmtMoney(DEFAULT_FIRST_LEVEL_CEILING)} decides when Second Level is needed.`);
  if (first?.maxRange != null && second?.minRange != null && second.minRange > first.maxRange + 0.01) {
    warnings.push(`Gap between ${fmtMoney(first.maxRange)} and ${fmtMoney(second.minRange)}: POs in that range go to both levels.`);
  }
  if (bands.some((b) => !(APPROVAL_LEVELS as readonly string[]).includes(b.actionButton ?? ""))) {
    warnings.push("A band has an unrecognised level name. Edit it and pick First Level or Second Level.");
  }

  return (
    <Card
      icon={KeyRound}
      tone={module.includes("Subcon") ? "violet" : "indigo"}
      title={module}
      description={second ? "Two tiers" : first ? "Single tier" : "Not configured"}
      actions={
        <Link href={`${APPROVAL_BASE}/create?module=${encodeURIComponent(module)}`} className={buttonClass("ghost", "sm")}>
          <Plus size={12} /> Band
        </Link>
      }
      bodyClassName="p-3 space-y-2"
    >
      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 ring-1 ring-inset ring-amber-600/15">
          <AlertTriangle size={12} className="mt-0.5 shrink-0" />
          {w}
        </p>
      ))}

      {ordered.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">No bands for this module.</p>
      ) : (
        ordered.map((b, i) => (
          <React.Fragment key={b.id}>
            {i > 0 && b.actionButton === "Second Level" && ordered[i - 1].actionButton === "First Level" && (
              <div className="flex justify-center text-slate-300">
                <ArrowDown size={14} />
              </div>
            )}
            <BandRow band={b} busy={busyId === b.id} onToggle={() => onToggle(b)} onVoid={() => onVoid(b)} />
          </React.Fragment>
        ))
      )}
    </Card>
  );
}

function BandRow({ band: b, busy, onToggle, onVoid }: { band: ApprovalBand; busy: boolean; onToggle: () => void; onVoid: () => void }) {
  const inactive = b.status !== "Active";
  const tier = b.actionButton === "First Level" ? "1" : b.actionButton === "Second Level" ? "2" : "?";
  return (
    <div className={`rounded-lg border p-3 ${inactive ? "border-dashed border-slate-200 bg-slate-50/60" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 ring-inset ${
              inactive ? "bg-slate-100 text-slate-400 ring-slate-500/15" : "bg-indigo-50 text-indigo-700 ring-indigo-600/15"
            }`}
          >
            {tier}
          </span>
          <div className="min-w-0">
            <p className={`text-[13px] font-semibold ${inactive ? "text-slate-500" : "text-slate-800"}`}>{b.actionButton ?? "Unnamed level"}</p>
            <p className="font-mono text-xs tabular-nums text-slate-600">{rangeLabel(b.minRange, b.maxRange)}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <StatusBadge status={b.status} />
          <Link href={`${APPROVAL_BASE}/edit/${b.id}`} className={buttonClass("secondary", "xs")} title="Edit">
            <Pencil size={11} /> Edit
          </Link>
          <button type="button" onClick={onToggle} disabled={busy} className={buttonClass(inactive ? "success" : "warn", "xs")} title={inactive ? "Activate" : "Deactivate"}>
            <Power size={11} />
          </button>
          <button type="button" onClick={onVoid} disabled={busy} className={buttonClass("danger", "xs")} title="Void">
            <Ban size={11} />
          </button>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {b.approvers.length === 0 ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-rose-600">
            <UserRound size={11} /> No approvers
          </span>
        ) : (
          b.approvers.map((a) => {
            const off = a.status !== "Active" || !a.user.isActive;
            return (
              <span
                key={a.id}
                title={`${a.user.email}${a.status !== "Active" ? " · approver inactive" : ""}${!a.user.isActive ? " · user account disabled" : ""}`}
                className={`inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px] ${off ? "border-slate-200 text-slate-400 line-through" : "border-slate-200 bg-white text-slate-700"}`}
              >
                <InitialsAvatar name={a.user.name} />
                {a.user.name}
              </span>
            );
          })
        )}
        {b.approvers.length > 1 && <Badge tone="slate">any one approves</Badge>}
      </div>
    </div>
  );
}
