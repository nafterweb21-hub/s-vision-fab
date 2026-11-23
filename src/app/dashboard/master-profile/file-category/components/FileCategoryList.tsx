"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Ban, FolderOpen, Folders, Pencil, Plus, Power, SearchX } from "lucide-react";
import { EmptyState, StatusBadge, buttonClass } from "@/components/form-ui";
import { SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { customConfirm } from "@/lib/customConfirm";
import { setFileCategoryStatusAction } from "../actions";
import { FILE_CATEGORY_BASE, FileCategoryBreadcrumb, type FileCategoryRow } from "./file-category-shared";

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

export default function FileCategoryList({ rows }: { rows: FileCategoryRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const r of rows) {
      if (r.status === "Void") c.Void += 1;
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
    const inTab = tab === "All" ? r.status !== "Void" : tab === "Inactive" ? r.status !== "Active" && r.status !== "Void" : r.status === tab;
    return inTab && (!q || r.name.toLowerCase().includes(q) || (r.remark ?? "").toLowerCase().includes(q));
  });
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const change = async (r: FileCategoryRow, status: string, done: string) => {
    setBusyId(r.id);
    const res = await setFileCategoryStatusAction(r.id, status);
    setBusyId(null);
    if (!res.success) return toast.error(res.error || "Failed to change status.");
    toast.success(done);
    router.refresh();
  };

  const toggle = async (r: FileCategoryRow) => {
    const next = r.status === "Active" ? "Inactive" : "Active";
    if (next === "Inactive" && !(await customConfirm(`Deactivate "${r.name}"? Existing files stay; new uploads can no longer use it.`))) return;
    void change(r, next, `"${r.name}" is now ${next}.`);
  };

  const voidRow = async (r: FileCategoryRow) => {
    const note = r.fileCount ? ` Its ${r.fileCount} file${r.fileCount === 1 ? "" : "s"} are kept.` : "";
    if (!(await customConfirm(`Void "${r.name}"? It can't be restored or reused, and new uploads can't use it.${note}`))) return;
    void change(r, "Void", `"${r.name}" voided.`);
  };

  const addButton = (
    <Link href={`${FILE_CATEGORY_BASE}/new`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Category
    </Link>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Folders size={18} />
          </span>
          <div className="min-w-0">
            <FileCategoryBreadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">File Category Profile</h1>
            <p className="text-xs text-slate-500">Categories for files attached to Work Orders. Only Active categories can receive new uploads.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => counts[t]}
        label={(t) => (t === "All" ? "All categories" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar value={search} onChange={setSearch} placeholder="Search by name or remark..." refreshing={false} hasFilters={hasFilters} onClear={clearFilters} />

        {visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No categories match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Folders} title="No file categories yet." description="Create categories such as Drawings, Customer PO or Test Reports." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Remark</th>
                  <th className="px-3 py-2 text-center font-medium">Files</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const voided = r.status === "Void";
                  const inactive = r.status !== "Active";
                  return (
                    <tr key={r.id} className={`group transition-colors hover:bg-indigo-50/40 ${voided ? "opacity-60" : ""}`}>
                      <td className="py-2 pl-4 pr-3">
                        <StatusBadge status={r.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-3 py-2">
                        <span className={`font-medium ${voided ? "text-slate-500 line-through" : inactive ? "text-slate-500" : "text-slate-800"}`}>{r.name}</span>
                      </td>
                      <td className="hidden max-w-[320px] px-3 py-2 md:table-cell">
                        <span className="block truncate text-xs text-slate-600" title={r.remark ?? ""}>
                          {r.remark || <span className="text-slate-300">—</span>}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-flex min-w-7 justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ring-1 ring-inset ${
                            r.fileCount ? "bg-indigo-50 text-indigo-700 ring-indigo-600/15" : "bg-slate-50 text-slate-400 ring-slate-500/10"
                          }`}
                          title={r.fileCount ? `${r.workOrderFileCount} on Work Orders, ${r.fileCount - r.workOrderFileCount} in the category library` : undefined}
                        >
                          {r.fileCount}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5 lg:opacity-75 lg:group-hover:opacity-100">
                          <Link href={`${FILE_CATEGORY_BASE}/${r.id}/files`} className={buttonClass("secondary", "sm")}>
                            <FolderOpen size={12} /> Files
                          </Link>
                          {!voided && (
                            <>
                              <Link href={`${FILE_CATEGORY_BASE}/${r.id}`} className={buttonClass("secondary", "sm")} title="Edit">
                                <Pencil size={12} />
                                <span className="hidden sm:inline">Edit</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => toggle(r)}
                                disabled={busyId === r.id}
                                className={buttonClass(inactive ? "success" : "warn", "sm")}
                                title={inactive ? "Activate" : "Deactivate"}
                              >
                                <Power size={12} />
                              </button>
                              <button type="button" onClick={() => voidRow(r)} disabled={busyId === r.id} className={buttonClass("danger", "sm")} title="Void">
                                <Ban size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> categories
        </p>
      )}
    </div>
  );
}
