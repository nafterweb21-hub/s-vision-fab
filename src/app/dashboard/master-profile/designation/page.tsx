"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Ban, Briefcase, Pencil, Plus, Power, SearchX } from "lucide-react";
import { Badge, EmptyState, StatusBadge, buttonClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { customConfirm } from "@/lib/customConfirm";
import type { DesignationListRow } from "@/lib/designation-profiles";
import { getDesignationListItems, toggleDesignationProfileStatus, voidDesignationProfileItem } from "./actions";
import { DESIGNATION_BASE, DesignationBreadcrumb } from "./components/designation-shared";

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

export default function DesignationProfilePage() {
  const [rows, setRows] = useState<DesignationListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getDesignationListItems();
    if (res.success) setRows(res.data);
    else setError(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const r of rows) {
      if (r.voided) c.Void += 1;
      else {
        c.All += 1;
        if (r.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [rows]);

  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) => {
    const inTab =
      tab === "Void" ? r.voided : !r.voided && (tab === "All" || (tab === "Active" ? r.status === "Active" : r.status !== "Active"));
    if (!inTab) return false;
    return !q || r.designation.toLowerCase().includes(q) || (r.remark ?? "").toLowerCase().includes(q);
  });
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const toggle = async (r: DesignationListRow) => {
    if (
      r.status === "Active" &&
      r.processes > 0 &&
      !(await customConfirm(`Deactivate ${r.designation}? It is mapped to ${r.processes} sub process${r.processes === 1 ? "" : "es"}; it will no longer be offered on new employees.`))
    )
      return;
    setBusyId(r.id);
    const res = await toggleDesignationProfileStatus(r.id);
    setBusyId(null);
    if (!res.success) return void toast.error(res.error);
    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: res.status } : x)));
    toast.success(`${r.designation} is now ${res.status}.`);
  };

  const voidRow = async (r: DesignationListRow) => {
    if (!(await customConfirm(`Void ${r.designation}? Voided designations are kept for audit and cannot be restored or reused.`))) return;
    setBusyId(r.id);
    const res = await voidDesignationProfileItem(r.id);
    setBusyId(null);
    if (!res.success) return void toast.error(res.error);
    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, voided: true, status: "Inactive" } : x)));
    toast.success(`${r.designation} voided.`);
  };

  const addButton = (
    <Link href={`${DESIGNATION_BASE}/new`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Designation
    </Link>
  );
  const firstLoad = loading && rows.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Briefcase size={18} />
          </span>
          <div className="min-w-0">
            <DesignationBreadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Designation Profile</h1>
            <p className="text-xs text-slate-500">Job titles for employees. A designation decides which sub processes its employees can run in the terminal.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All designations" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by designation or remark..."
          refreshing={loading && rows.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading designations..." />
        ) : error ? (
          <div>
            <ErrorBlock message={error} />
            <div className="px-4 pb-4">
              <button type="button" onClick={load} className={buttonClass("secondary", "md")}>
                Retry
              </button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No designations match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Briefcase} title="No designations yet." description="Add the job titles you assign to employees." action={addButton} />
          )
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Designation</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Remark</th>
                  <th className="px-3 py-2 text-center font-medium">Employees</th>
                  <th className="hidden px-3 py-2 text-center font-medium sm:table-cell" title="Sub processes this designation may run in the terminal">
                    Processes
                  </th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const muted = r.voided || r.status !== "Active";
                  return (
                    <tr key={r.id} className={`group transition-colors hover:bg-indigo-50/40 ${r.voided ? "opacity-70" : ""}`}>
                      <td className="py-2 pl-4 pr-3">{r.voided ? <Badge tone="rose" dot>Void</Badge> : <StatusBadge status={r.status} />}</td>
                      <td className="px-3 py-2">
                        <Link
                          href={`${DESIGNATION_BASE}/${r.id}/edit`}
                          className={`font-medium hover:text-indigo-700 hover:underline ${muted ? "text-slate-500" : "text-slate-800"} ${r.voided ? "line-through" : ""}`}
                        >
                          {r.designation}
                        </Link>
                      </td>
                      <td className="hidden max-w-[320px] px-3 py-2 lg:table-cell">
                        <span className="block truncate text-xs text-slate-600" title={r.remark ?? ""}>
                          {r.remark || <span className="text-slate-300">—</span>}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <CountPill n={r.employees} />
                      </td>
                      <td className="hidden px-3 py-2 text-center sm:table-cell">
                        <CountPill n={r.processes} />
                      </td>
                      <td className="px-4 py-2 text-right">
                        {r.voided ? (
                          <Link href={`${DESIGNATION_BASE}/${r.id}/edit`} className={buttonClass("ghost", "sm")}>
                            View
                          </Link>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5 lg:opacity-75 lg:group-hover:opacity-100">
                            <Link href={`${DESIGNATION_BASE}/${r.id}/edit`} className={buttonClass("secondary", "sm")}>
                              <Pencil size={12} /> Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => toggle(r)}
                              disabled={busyId === r.id}
                              className={buttonClass(r.status === "Active" ? "warn" : "success", "sm")}
                              title={r.status === "Active" ? "Deactivate" : "Activate"}
                            >
                              <Power size={12} />
                              <span className="hidden sm:inline">{r.status === "Active" ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button type="button" onClick={() => voidRow(r)} disabled={busyId === r.id} className={buttonClass("danger", "sm")} title="Void">
                              <Ban size={12} />
                              <span className="hidden sm:inline">Void</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!error && rows.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> designations
        </p>
      )}
    </div>
  );
}

function CountPill({ n }: { n: number }) {
  return (
    <span
      className={`inline-flex min-w-7 justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ring-1 ring-inset ${
        n ? "bg-indigo-50 text-indigo-700 ring-indigo-600/15" : "bg-slate-50 text-slate-400 ring-slate-500/10"
      }`}
    >
      {n}
    </span>
  );
}
