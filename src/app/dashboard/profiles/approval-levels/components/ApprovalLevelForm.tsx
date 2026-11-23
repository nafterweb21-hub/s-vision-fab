"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, KeyRound, Loader2, Plus, Save, Users, X } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Badge, Card, EmptyState, Field, InitialsAvatar, Segmented, StatusBadge, buttonClass, iconButtonDangerClass, inputClass, selectTriggerSmClass } from "@/components/form-ui";
import { FormError } from "@/components/master-profile/ProfileParts";
import { APPROVAL_LEVELS, APPROVAL_MODULES } from "@/lib/approval-level-options";
import type { ApprovalBand, ApprovalUser } from "@/lib/approval-levels";
import { APPROVAL_BASE, ApprovalBreadcrumb, rangeLabel } from "./approval-shared";

type ApproverRow = { key: number; userId: string; status: "Active" | "Inactive" };

const toMoneyInput = (n: number | null) => (n == null ? "" : n.toFixed(2));
const parseMoney = (s: string) => (s.trim() === "" ? null : Number(s));

export default function ApprovalLevelForm({ users, band, initialModule }: { users: ApprovalUser[]; band?: ApprovalBand; initialModule?: string }) {
  const router = useRouter();
  const isEdit = !!band;

  const [module, setModule] = useState<string>(band?.module ?? initialModule ?? APPROVAL_MODULES[0]);
  const [level, setLevel] = useState<string>(
    band?.actionButton && (APPROVAL_LEVELS as readonly string[]).includes(band.actionButton) ? band.actionButton : "First Level"
  );
  const [minRange, setMinRange] = useState(isEdit ? toMoneyInput(band!.minRange) : "0.00");
  const [maxRange, setMaxRange] = useState(isEdit ? toMoneyInput(band!.maxRange) : "499.99");
  const [approvers, setApprovers] = useState<ApproverRow[]>(
    band?.approvers.map((a, i) => ({ key: i, userId: a.userId, status: a.status === "Inactive" ? "Inactive" : "Active" })) ?? []
  );
  const [nextKey, setNextKey] = useState(band?.approvers.length ?? 0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Approvers already on this band whose user account was since disabled still need a label.
  const userById = new Map<string, { name: string; email: string; disabled?: boolean }>(users.map((u) => [u.id, u]));
  band?.approvers.forEach((a) => {
    if (!userById.has(a.userId)) userById.set(a.userId, { name: a.user.name, email: a.user.email, disabled: true });
  });

  const chosen = new Set(approvers.map((a) => a.userId));
  const addApprover = () => {
    const free = users.find((u) => !chosen.has(u.id));
    if (!free) return toast.error("Every active user is already on this band.");
    setApprovers((rows) => [...rows, { key: nextKey, userId: free.id, status: "Active" }]);
    setNextKey((k) => k + 1);
  };
  const updateRow = (key: number, patch: Partial<ApproverRow>) => setApprovers((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const removeRow = (key: number) => setApprovers((rows) => rows.filter((r) => r.key !== key));

  const min = parseMoney(minRange);
  const max = parseMoney(maxRange);
  const rangeError =
    (min != null && (!Number.isFinite(min) || min < 0)) || (max != null && (!Number.isFinite(max) || max < 0))
      ? "Ranges must be numbers of 0 or more."
      : min != null && max != null && min > max
        ? "Min Range cannot exceed Max Range."
        : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (rangeError) return setError(rangeError);
    if (approvers.length === 0) return setError("Assign at least one Approval Person.");
    if (!approvers.some((a) => a.status === "Active")) return setError("At least one approver must be Active.");

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `/api/profiles/approval-levels/${band!.id}` : "/api/profiles/approval-levels", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          module,
          actionButton: level,
          minRange: min,
          maxRange: max,
          approvers: approvers.map(({ userId, status }) => ({ userId, status })),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save approval band.");
      toast.success(isEdit ? "Approval band updated." : "Approval band created.");
      router.push(APPROVAL_BASE);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save approval band.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <KeyRound size={14} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <ApprovalBreadcrumb current={isEdit ? "Edit band" : "New band"} />
              </div>
              <Link href={APPROVAL_BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Approval Level Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">
                  {module} · {level}
                </h1>
                {isEdit ? <StatusBadge status={band!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={APPROVAL_BASE} className={buttonClass("ghost", "md")}>
              Cancel
            </Link>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Band"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-5">
        <Card icon={KeyRound} tone="indigo" title="Value band" description="Which POs this band covers" className="xl:col-span-2 xl:self-start">
          <div className="space-y-3">
            <Field label="Module" required>
              <Segmented value={module} onChange={setModule} options={APPROVAL_MODULES.map((m) => ({ value: m, label: m.replace("Purchase Order - ", "PO – ") }))} fullWidth />
            </Field>
            <Field
              label="Level"
              required
              help={level === "First Level" ? "Approves every PO in this module first." : "Approves after First Level, for POs above the First Level ceiling."}
            >
              <Segmented value={level} onChange={setLevel} options={APPROVAL_LEVELS} fullWidth variant="primary" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min Range" help="Base currency">
                <input type="number" step="0.01" min="0" value={minRange} onChange={(e) => setMinRange(e.target.value)} placeholder="0.00" className={`${inputClass} text-right font-mono tabular-nums`} />
              </Field>
              <Field label="Max Range" help={level === "First Level" ? "Above this, Second Level is needed." : "Leave empty for no upper limit."}>
                <input type="number" step="0.01" min="0" value={maxRange} onChange={(e) => setMaxRange(e.target.value)} placeholder="No limit" className={`${inputClass} text-right font-mono tabular-nums`} />
              </Field>
            </div>
            <p className={`rounded-md px-2.5 py-1.5 text-[12px] ${rangeError ? "bg-rose-50 text-rose-700" : "bg-slate-50 text-slate-600"}`}>
              {rangeError ?? (
                <>
                  Covers <span className="font-mono font-medium tabular-nums">{rangeLabel(min, max)}</span>
                </>
              )}
            </p>
          </div>
        </Card>

        <Card
          icon={Users}
          tone="violet"
          title="Approval persons"
          description="Any one active approver can approve a PO in this band"
          className="xl:col-span-3"
          actions={
            <button type="button" onClick={addApprover} className={buttonClass("secondary", "sm")}>
              <Plus size={12} /> Add approver
            </button>
          }
          bodyClassName="p-0"
        >
          {approvers.length === 0 ? (
            <EmptyState
              icon={Users}
              tone="violet"
              title="No approvers yet"
              description="Add the users who can approve POs in this band."
              action={
                <button type="button" onClick={addApprover} className={buttonClass("primary", "md")}>
                  <Plus size={14} /> Add approver
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {approvers.map((row, i) => {
                const u = userById.get(row.userId);
                return (
                  <li key={row.key} className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center">
                    <span className="hidden w-4 text-right text-[11px] tabular-nums text-slate-400 sm:block">{i + 1}</span>
                    <InitialsAvatar name={u?.name ?? "?"} />
                    <div className="min-w-0 flex-1">
                      <SearchableSelect value={row.userId} onChange={(e) => updateRow(row.key, { userId: e.target.value })} className={`${selectTriggerSmClass} w-full`}>
                        {[...userById.entries()]
                          .filter(([id]) => id === row.userId || !chosen.has(id))
                          .map(([id, opt]) => (
                            <option key={id} value={id}>
                              {opt.name}
                              {opt.disabled ? " (disabled)" : ""}
                            </option>
                          ))}
                      </SearchableSelect>
                      <p className="mt-0.5 truncate text-[11px] text-slate-400">
                        {u?.email ?? "—"}
                        {u?.disabled && <span className="ml-1 text-amber-600">· user account disabled</span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Segmented
                        value={row.status}
                        onChange={(v) => updateRow(row.key, { status: v })}
                        options={["Active", "Inactive"] as const}
                        size="sm"
                        ariaLabel="Approver status"
                      />
                      <button type="button" onClick={() => removeRow(row.key)} className={iconButtonDangerClass} aria-label="Remove approver">
                        <X size={13} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </form>
  );
}
