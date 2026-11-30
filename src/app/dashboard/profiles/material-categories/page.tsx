"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, FolderTree, Loader2, Lock, Pencil, Plus, Power, Save, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type CategoryItem = {
  id: string;
  /** Category name — immutable once saved. */
  category: string;
  remark: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  /** Material profiles filed under this category (any status). */
  materialCount: number;
};

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const API = "/api/profiles/material-categories";
const MATERIALS = "/dashboard/master-profile/material";

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <Link href="/dashboard/profiles" className="hover:text-slate-600">Profiles</Link>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Material Category Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Material Category Profile</span>
      )}
    </nav>
  );
}

export default function MaterialCategoryPage() {
  const [items, setItems] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a CategoryItem = edit form. */
  const [editing, setEditing] = useState<CategoryItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load material categories.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load material categories.");
    } finally {
      setLoading(false);
    }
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
    .filter((x) => !q || x.category.toLowerCase().includes(q) || (x.remark || "").toLowerCase().includes(q))
    .sort((a, b) => a.category.localeCompare(b.category));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const send = async (x: CategoryItem, init: RequestInit, next: Partial<CategoryItem>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await fetch(`${API}/${x.id}`, { ...init, headers: { "Content-Type": "application/json" } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update category.");
      setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...next } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: CategoryItem) => {
    const status = x.status === "Active" ? "Inactive" : "Active";
    return send(x, { method: "PATCH", body: JSON.stringify({ status }) }, { status }, `${x.category} is now ${status}.`);
  };
  const voidItem = async (x: CategoryItem) => {
    const used = x.materialCount > 0 ? ` The ${x.materialCount} material${x.materialCount === 1 ? "" : "s"} filed under it keep it.` : "";
    if (!(await customConfirm(`Void category "${x.category}"? It will no longer be offered on new materials.${used} This cannot be undone.`))) return;
    // DELETE on this route voids the record (no hard delete).
    void send(x, { method: "DELETE" }, { status: "Void" }, `${x.category} voided.`);
  };

  if (editing) {
    return (
      <CategoryForm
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
      <Plus size={14} /> New Category
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <FolderTree size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Material Category Profile</h1>
            <p className="text-xs text-slate-500">
              Groups for the <Link href={MATERIALS} className="font-medium text-indigo-600 hover:underline">Material Profile</Link>, e.g. Raw Plates or Welding Rods. Only active categories are offered on new materials.
            </p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All categories" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by category or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading material categories..." />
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
              title="No categories match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={FolderTree} title="No material categories yet." description="Add the groups your materials fall into, e.g. Raw Plates." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Category</th>
                  <th className="px-3 py-2 text-right font-medium">Materials</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Remark</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Updated</th>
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
                            <FolderTree size={13} />
                          </span>
                          <span className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.category}>
                            {x.category}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <span className={`font-mono tabular-nums ${x.materialCount ? "font-semibold text-slate-900" : "text-slate-300"}`}>{x.materialCount}</span>
                      </td>
                      <td className="hidden max-w-[380px] px-3 py-2 md:table-cell">
                        <p className={`truncate text-xs ${x.remark ? "text-slate-600" : "text-slate-300"}`} title={x.remark || ""}>{x.remark || "—"}</p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 lg:table-cell">{fmtDate(x.updatedAt)}</td>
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> categories
        </p>
      )}
    </div>
  );
}

function CategoryForm({ item, onCancel, onSaved }: { item: CategoryItem | null; onCancel: () => void; onSaved: (saved: CategoryItem, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [category, setCategory] = useState(item?.category ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [status, setStatus] = useState<"Active" | "Inactive">(item?.status === "Inactive" ? "Inactive" : "Active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = category.trim();
    if (!name) {
      setMissing(true);
      setError("Please fill: Category Name.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `${API}/${item!.id}` : API, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: name, remark: remark.trim() || null, status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save category.");
      toast.success(isEdit ? "Category updated." : "Category created.");
      onSaved(json.data as CategoryItem, !isEdit);
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save category.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.category : category.trim() || "New Category";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <FolderTree size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Material Category Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
              {isEdit && (
                <p className="text-[11px] text-slate-400">
                  {item!.materialCount} material{item!.materialCount === 1 ? "" : "s"} · Created {fmtDate(item!.createdAt)} · Updated {fmtDate(item!.updatedAt)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button type="button" onClick={onCancel} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Category"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={FolderTree} tone="indigo" title="Category" description="The category name is locked once saved" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Category Name" required={!isEdit} error={missing ? "Required" : undefined} help={isEdit ? undefined : "e.g. Raw Plates. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between`}>
                  <span className="truncate">{item!.category}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setMissing(false);
                  }}
                  autoFocus
                  placeholder="e.g. Raw Plates, Welding Rods"
                  className={`${inputClass} ${missing ? "border-rose-300 bg-rose-50/40" : ""}`}
                />
              )}
            </Field>
            <Field label="Status" help={status === "Inactive" ? "Inactive categories aren't offered on new materials." : undefined}>
              <Segmented options={["Active", "Inactive"] as const} value={status} onChange={setStatus} variant="primary" ariaLabel="Status" />
            </Field>
          </div>
        </Card>

        <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed" className="xl:self-start">
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} autoFocus={isEdit} rows={5} placeholder="Optional notes about this category..." className={`${textareaClass} resize-y`} />
        </Card>
      </div>
    </form>
  );
}
