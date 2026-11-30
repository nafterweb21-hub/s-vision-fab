"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Layers, Loader2, Lock, Pencil, Plus, Power, Save, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";
import { createMaterialTypeProfile, getMaterialTypesList, toggleMaterialTypeStatus, updateMaterialTypeProfile, voidMaterialTypeProfile } from "./actions";

type MaterialTypeItem = {
  id: string;
  /** Immutable once saved, e.g. "Stainless Steel". */
  type: string;
  remark: string | null;
  status: string;
};

type ActionResult = { success: boolean; data?: unknown; error?: string };

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Material Type Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Material Type Profile</span>
      )}
    </nav>
  );
}

export default function MaterialTypePage() {
  const [items, setItems] = useState<MaterialTypeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a MaterialTypeItem = edit form. */
  const [editing, setEditing] = useState<MaterialTypeItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getMaterialTypesList();
    if (res.success && res.data) setItems(res.data as MaterialTypeItem[]);
    else setError(res.error || "Failed to load material types.");
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const x of items) {
      if (x.status === "Void") c.Void += 1;
      else {
        c.All += 1;
        if (x.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [items]);

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((x) => (tab === "All" ? x.status !== "Void" : tab === "Inactive" ? x.status !== "Active" && x.status !== "Void" : x.status === tab))
    .filter((x) => !q || x.type.toLowerCase().includes(q) || (x.remark || "").toLowerCase().includes(q))
    .sort((a, b) => a.type.localeCompare(b.type));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const run = async (x: MaterialTypeItem, action: () => Promise<ActionResult>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error || "Failed to update material type.");
      if (res.data) setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...(res.data as MaterialTypeItem) } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update material type.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: MaterialTypeItem) => run(x, () => toggleMaterialTypeStatus(x.id, x.status), `${x.type} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidItem = async (x: MaterialTypeItem) => {
    if (!(await customConfirm(`Void material type "${x.type}"? It will no longer be offered on work order routing, timesheets, the terminal or inventory; existing records keep it. This cannot be undone.`))) return;
    void run(x, () => voidMaterialTypeProfile(x.id), `${x.type} voided.`);
  };

  if (editing) {
    return (
      <MaterialTypeForm
        item={editing === "new" ? null : editing}
        onCancel={() => setEditing(null)}
        onSaved={(saved, isNew) => {
          setItems((prev) => (isNew ? [saved, ...prev] : prev.map((x) => (x.id === saved.id ? saved : x))));
          setEditing(null);
        }}
      />
    );
  }

  const addButton = (
    <button type="button" onClick={() => setEditing("new")} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Material Type
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Layers size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Material Type Profile</h1>
            <p className="text-xs text-slate-500">Material grades such as Stainless Steel or Mild Steel, picked on work order routing and welding timesheets, the terminal and inventory. Only active types are offered.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All types" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by type or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading material types..." />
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
              title="No material types match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Layers} title="No material types yet." description="Add the grades you work with, e.g. Stainless Steel 304." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Type</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Remark</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((x) => {
                  const voided = x.status === "Void";
                  const busy = busyId === x.id;
                  return (
                    <tr key={x.id} className={`group transition-colors ${voided ? "opacity-60" : "hover:bg-indigo-50/40"}`}>
                      <td className="py-2 pl-4 pr-3">
                        <div className="flex min-w-0 max-w-[320px] items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                            <Layers size={13} />
                          </span>
                          <span className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.type}>
                            {x.type}
                          </span>
                        </div>
                      </td>
                      <td className="hidden max-w-[420px] px-3 py-2 md:table-cell">
                        <p className={`truncate text-xs ${x.remark ? "text-slate-600" : "text-slate-300"}`} title={x.remark || ""}>{x.remark || "—"}</p>
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={x.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-4 py-2">
                        {!voided && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button type="button" onClick={() => setEditing(x)} className={buttonClass("secondary", "sm")}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(x)}
                              disabled={busy}
                              className={buttonClass(x.status === "Active" ? "warn" : "success", "sm")}
                              title={x.status === "Active" ? "Deactivate" : "Activate"}
                            >
                              <Power size={12} />
                              <span className="hidden sm:inline">{x.status === "Active" ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button type="button" onClick={() => voidItem(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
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

      {!error && items.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> material types
        </p>
      )}
    </div>
  );
}

function MaterialTypeForm({ item, onCancel, onSaved }: { item: MaterialTypeItem | null; onCancel: () => void; onSaved: (saved: MaterialTypeItem, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [type, setType] = useState(item?.type ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [status, setStatus] = useState<"Active" | "Inactive">(item?.status === "Inactive" ? "Inactive" : "Active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEdit && !type.trim()) {
      setMissing(true);
      setError("Please fill: Type.");
      return;
    }

    setSaving(true);
    const res: ActionResult = isEdit
      ? await updateMaterialTypeProfile(item!.id, { remark, status })
      : await createMaterialTypeProfile({ type: type.trim(), remark, status });
    if (res.success && res.data) {
      toast.success(isEdit ? "Material type updated." : "Material type created.");
      onSaved(res.data as MaterialTypeItem, !isEdit);
    } else {
      setError(res.error || "Failed to save material type.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.type : type.trim() || "New Material Type";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Layers size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Material Type Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button type="button" onClick={onCancel} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Material Type"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Layers} tone="indigo" title="Material type" description="The type name is locked once saved" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Type" required={!isEdit} error={missing ? "Required" : undefined} help={isEdit ? undefined : "e.g. Stainless Steel 304. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between`}>
                  <span className="truncate">{item!.type}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value);
                    setMissing(false);
                  }}
                  autoFocus
                  placeholder="e.g. Stainless Steel 304"
                  className={`${inputClass} ${missing ? "border-rose-300 bg-rose-50/40" : ""}`}
                />
              )}
            </Field>
            <Field label="Status">
              <Segmented options={["Active", "Inactive"] as const} value={status} onChange={setStatus} variant="primary" ariaLabel="Status" />
            </Field>
          </div>
        </Card>

        <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed" className="xl:self-start">
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} autoFocus={isEdit} rows={5} placeholder="Optional notes, e.g. grade or where it is used..." className={`${textareaClass} resize-y`} />
        </Card>
      </div>
    </form>
  );
}
