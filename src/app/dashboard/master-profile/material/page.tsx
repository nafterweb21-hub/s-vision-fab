"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Boxes, ImageIcon, Loader2, Lock, Package, Pencil, Plus, Power, Ruler, Save, SearchX, StickyNote, X } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Badge, Card, EmptyState, Field, StatusBadge, buttonClass, inputClass, readOnlyClass, selectTriggerClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { canDelete } from "@/lib/access";
import { customConfirm } from "@/lib/customConfirm";
import { MaterialImageField } from "./MaterialImageField";
import {
  createMaterialCategory,
  createMaterialProfile,
  getMaterialCategories,
  getMaterialProfiles,
  toggleMaterialStatus,
  updateMaterialProfile,
  voidMaterialProfile,
} from "./actions";

type Category = { id: string; name: string; description: string | null; status: string };

type MaterialItem = {
  id: string;
  /** Part No and description are immutable once saved. */
  partNo: string | null;
  description: string;
  shape: string;
  size: string | null;
  categoryId: string;
  category?: Category | null;
  remark: string | null;
  imageUrl: string | null;
  status: string;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type ActionResult = { success: boolean; data?: unknown; error?: string };

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const PATH = "/dashboard/master-profile/material";

const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Material Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Material Profile</span>
      )}
    </nav>
  );
}

function Thumb({ url, size = "sm" }: { url: string | null; size?: "sm" | "md" }) {
  const box = size === "md" ? "h-9 w-9" : "h-8 w-8";
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${box} shrink-0 rounded-lg border border-slate-200 bg-white object-contain`} />
  ) : (
    <span className={`inline-flex ${box} shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15`}>
      <Package size={size === "md" ? 15 : 13} />
    </span>
  );
}

export default function MaterialProfilePage() {
  const { data: session } = useSession();
  const allowVoid = canDelete(session?.user?.permissions, "MATERIAL_PROFILE", session?.user?.role);

  const [items, setItems] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [categoryFilter, setCategoryFilter] = useState("");
  /** null = list; "new" = create form; a MaterialItem = edit form. */
  const [editing, setEditing] = useState<MaterialItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [mRes, cRes] = await Promise.all([getMaterialProfiles(), getMaterialCategories()]);
    if (cRes.success && cRes.data) setCategories(cRes.data as Category[]);
    if (mRes.success && mRes.data) {
      const rows = mRes.data as MaterialItem[];
      setItems(rows);
      // Deep link from Inventory: /dashboard/master-profile/material?edit=<id>
      const editId = new URLSearchParams(window.location.search).get("edit");
      if (editId) {
        const target = rows.find((r) => r.id === editId);
        if (target && target.status !== "Void") setEditing(target);
        else if (target) toast.error("That material is voided and can no longer be edited.");
        window.history.replaceState(null, "", PATH);
      }
    } else setError(mRes.error || "Failed to load materials.");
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
    .filter((x) => !categoryFilter || x.categoryId === categoryFilter)
    .filter((x) => !q || [x.partNo, x.description, x.shape, x.size, x.category?.name, x.remark].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => (a.partNo || "￿").localeCompare(b.partNo || "￿") || a.description.localeCompare(b.description));
  const hasFilters = q !== "" || tab !== "All" || categoryFilter !== "";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
    setCategoryFilter("");
  };

  const label = (x: MaterialItem) => x.partNo || x.description;

  const run = async (x: MaterialItem, action: () => Promise<ActionResult>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error || "Failed to update material.");
      if (res.data) setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...(res.data as MaterialItem), category: y.category } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update material.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: MaterialItem) => run(x, () => toggleMaterialStatus(x.id), `${label(x)} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidItem = async (x: MaterialItem) => {
    if (!(await customConfirm(`Void material "${label(x)}"? It will no longer be offered on new POs and PRs; past documents and its inventory history keep it. This cannot be undone.`))) return;
    void run(x, () => voidMaterialProfile(x.id), `${label(x)} voided.`);
  };

  if (editing) {
    return (
      <MaterialForm
        item={editing === "new" ? null : editing}
        categories={categories}
        onCategoryCreated={(c) => setCategories((prev) => [...prev, c].sort((a, b) => a.name.localeCompare(b.name)))}
        onCancel={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void load();
        }}
      />
    );
  }

  const addButton = (
    <button type="button" onClick={() => setEditing("new")} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Material
    </button>
  );
  const firstLoad = loading && items.length === 0;
  const usedCategoryIds = new Set(items.map((x) => x.categoryId));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Boxes size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Material Profile</h1>
            <p className="text-xs text-slate-500">Master list of materials bought on purchase requisitions and orders. Only active materials are offered; each one has a line in Inventory.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All materials" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by part no, description, shape, size or category..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />
        {categories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 px-4 py-2">
            <span className="mr-1 text-[11px] font-medium text-slate-500">Category</span>
            {[{ id: "", name: "All" }, ...categories.filter((c) => usedCategoryIds.has(c.id))].map((c) => {
              const active = categoryFilter === c.id;
              return (
                <button
                  key={c.id || "all"}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className={`h-6 rounded-full px-2.5 text-[11px] font-medium ring-1 ring-inset transition-colors ${
                    active ? "bg-indigo-600 text-white ring-indigo-600" : "bg-white text-slate-600 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:ring-indigo-200"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        )}

        {firstLoad ? (
          <LoadingBlock label="Loading materials..." />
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
              title="No materials match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Boxes} title="No materials yet." description="Add the materials you buy, e.g. MS Round Bar 50mm." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Material</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Category</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Shape / Size</th>
                  <th className="hidden px-3 py-2 font-medium xl:table-cell">Remark</th>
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
                        <div className="flex min-w-0 max-w-[340px] items-center gap-2.5">
                          <Thumb url={x.imageUrl} />
                          <div className="min-w-0">
                            <p className={`truncate font-mono text-[13px] font-semibold ${voided ? "text-slate-500 line-through" : x.partNo ? "text-slate-900" : "text-slate-300"}`} title={x.partNo || ""}>
                              {x.partNo || "No part no"}
                            </p>
                            <p className="truncate text-[11px] text-slate-500" title={x.description}>{x.description}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2 md:table-cell">
                        {x.category ? <Badge tone="slate">{x.category.name}</Badge> : <span className="text-xs text-slate-300">—</span>}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs sm:table-cell">
                        <span className="text-slate-700">{x.shape}</span>
                        {x.size && <span className="text-slate-400"> · {x.size}</span>}
                      </td>
                      <td className="hidden max-w-[220px] px-3 py-2 xl:table-cell">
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
                            {allowVoid && (
                              <button type="button" onClick={() => voidItem(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
                                <Ban size={12} />
                                <span className="hidden sm:inline">Void</span>
                              </button>
                            )}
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> materials
        </p>
      )}
    </div>
  );
}

type FormKey = "description" | "shape" | "categoryId";

function MaterialForm({
  item,
  categories,
  onCategoryCreated,
  onCancel,
  onSaved,
}: {
  item: MaterialItem | null;
  categories: Category[];
  onCategoryCreated: (c: Category) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!item;
  const [partNo, setPartNo] = useState(item?.partNo ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [shape, setShape] = useState(item?.shape ?? "");
  const [size, setSize] = useState(item?.size ?? "");
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<FormKey>>(new Set());

  // Inline "new category" panel.
  const [addingCat, setAddingCat] = useState(false);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  const clearMissing = (k: FormKey) => {
    if (missing.has(k)) setMissing((m) => new Set([...m].filter((x) => x !== k)));
  };
  const invalid = (k: FormKey) => (missing.has(k) ? "border-rose-300 bg-rose-50/40" : "");
  const err = (k: FormKey) => (missing.has(k) ? "Required" : undefined);

  // A category voided since this material was saved still needs to show as selected.
  const options = useMemo(() => {
    const list = categories.filter((c) => c.status === "Active" || c.id === categoryId);
    if (item?.category && !list.some((c) => c.id === item.category!.id)) list.push(item.category);
    return list;
  }, [categories, categoryId, item]);

  const saveCategory = async () => {
    setCatError(null);
    if (!catName.trim()) return setCatError("Category name is required.");
    setCatSaving(true);
    const res = await createMaterialCategory({ name: catName.trim(), description: catDesc.trim() || undefined });
    setCatSaving(false);
    if (!res.success || !res.data) return setCatError(res.error || "Failed to create category.");
    const created = res.data as Category;
    onCategoryCreated(created);
    setCategoryId(created.id);
    clearMissing("categoryId");
    setAddingCat(false);
    setCatName("");
    setCatDesc("");
    toast.success(`Category ${created.name} created.`);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty: [FormKey, string][] = [];
    if (!isEdit && !description.trim()) empty.push(["description", "Description"]);
    if (!shape.trim()) empty.push(["shape", "Shape"]);
    if (!categoryId) empty.push(["categoryId", "Category"]);
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }

    setSaving(true);
    const common = { shape: shape.trim(), size: size.trim(), categoryId, remark: remark.trim(), imageUrl: imageUrl || null };
    const res: ActionResult = isEdit
      ? await updateMaterialProfile(item!.id, common)
      : await createMaterialProfile({ ...common, partNo: partNo.trim() || undefined, description: description.trim() });
    if (res.success) {
      toast.success(isEdit ? "Material updated." : "Material created.");
      onSaved();
    } else {
      setError(res.error || "Failed to save material.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.partNo || item!.description : partNo.trim() || description.trim() || "New Material";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Thumb url={imageUrl || null} size="md" />
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Material Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
              {isEdit && (
                <p className="truncate text-[11px] text-slate-400">
                  {item!.partNo ? `${item!.description} · ` : ""}Created {fmtDate(item!.createdAt)} · Updated {fmtDate(item!.updatedAt)}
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
              {isEdit ? "Save Changes" : "Create Material"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card icon={Package} tone="indigo" title="Identification" description="Part No and description are locked once saved">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Part No" help={isEdit ? undefined : "Optional. Must be unique."}>
                {isEdit ? (
                  <div className={`${readOnlyClass} flex items-center justify-between font-mono`}>
                    <span className="truncate">{item!.partNo || "—"}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                  </div>
                ) : (
                  <input value={partNo} onChange={(e) => setPartNo(e.target.value)} autoFocus placeholder="e.g. MAT-1001" className={`${inputClass} font-mono`} />
                )}
              </Field>
              <Field label="Category" required error={err("categoryId")}>
                <div className="flex gap-1.5">
                  <div className="min-w-0 flex-1">
                    <SearchableSelect
                      value={categoryId}
                      onChange={(e) => {
                        setCategoryId(e.target.value);
                        clearMissing("categoryId");
                      }}
                      className={`${selectTriggerClass} w-full ${invalid("categoryId")}`}
                    >
                      <option value="">Select category</option>
                      {options.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.status !== "Active" ? ` (${c.status})` : ""}
                        </option>
                      ))}
                    </SearchableSelect>
                  </div>
                  {!addingCat && (
                    <button type="button" onClick={() => setAddingCat(true)} className={buttonClass("secondary", "md")} title="Add a new category">
                      <Plus size={13} /> New
                    </button>
                  )}
                </div>
              </Field>

              {addingCat && (
                <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-indigo-800">New category</p>
                    <button type="button" onClick={() => setAddingCat(false)} className={buttonClass("ghost", "xs")} aria-label="Close">
                      <X size={12} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
                    <input
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void saveCategory();
                        }
                      }}
                      autoFocus
                      placeholder="Name, e.g. Mild Steel"
                      className={inputClass}
                    />
                    <input value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Description (optional)" className={inputClass} />
                    <button type="button" onClick={saveCategory} disabled={catSaving} className={buttonClass("primary", "md")}>
                      {catSaving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add
                    </button>
                  </div>
                  {catError && <p className="text-[11px] font-medium text-rose-600">{catError}</p>}
                </div>
              )}

              <Field label="Description" required={!isEdit} error={err("description")} help={isEdit ? undefined : "Shown on POs and PRs. Must be unique."} className="sm:col-span-2">
                {isEdit ? (
                  <div className={`${readOnlyClass} flex items-center justify-between`}>
                    <span className="truncate">{item!.description}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                  </div>
                ) : (
                  <input
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      clearMissing("description");
                    }}
                    placeholder="e.g. MS Round Bar EN8"
                    className={`${inputClass} ${invalid("description")}`}
                  />
                )}
              </Field>
            </div>
          </Card>

          <Card icon={Ruler} tone="sky" title="Specification" description="Shown with the description on POs and PRs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Shape" required error={err("shape")}>
                <input
                  value={shape}
                  onChange={(e) => {
                    setShape(e.target.value);
                    clearMissing("shape");
                  }}
                  autoFocus={isEdit}
                  placeholder="e.g. Round Bar"
                  className={`${inputClass} ${invalid("shape")}`}
                />
              </Field>
              <Field label="Size">
                <input value={size} onChange={(e) => setSize(e.target.value)} placeholder="e.g. Ø50 x 3000mm" className={inputClass} />
              </Field>
            </div>
          </Card>

          <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed">
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={3} placeholder="Optional notes about this material..." className={`${textareaClass} resize-y`} />
          </Card>
        </div>

        <Card icon={ImageIcon} tone="slate" title="Image" description="Printed on purchase orders and requisitions" className="xl:self-start">
          <MaterialImageField value={imageUrl} onChange={setImageUrl} />
        </Card>
      </div>
    </form>
  );
}
