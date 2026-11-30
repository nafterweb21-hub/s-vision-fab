"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Loader2, Lock, PackageCheck, Pencil, Plus, Power, Save, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type FinishedGood = {
  id: string;
  /** Part No and description are immutable once saved. */
  partNo: string | null;
  description: string;
  remark: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

type Sort = "partNo" | "description" | "newest";
const SORTS: { value: Sort; label: string }[] = [
  { value: "partNo", label: "Part No" },
  { value: "description", label: "Description" },
  { value: "newest", label: "Newest" },
];

const API = "/api/profiles/finished-good";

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
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Finished Good Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Finished Good Profile</span>
      )}
    </nav>
  );
}

export default function FinishedGoodProfilePage() {
  const [items, setItems] = useState<FinishedGood[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [sort, setSort] = useState<Sort>("partNo");
  /** null = list; "new" = create form; a FinishedGood = edit form. */
  const [editing, setEditing] = useState<FinishedGood | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load finished goods.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load finished goods.");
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
    .filter((x) => !q || [x.partNo, x.description, x.remark].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) =>
      sort === "newest"
        ? b.createdAt.localeCompare(a.createdAt)
        : sort === "description"
          ? a.description.localeCompare(b.description)
          : // Items without a part no sort last.
            (a.partNo || "￿").localeCompare(b.partNo || "￿") || a.description.localeCompare(b.description)
    );
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const label = (x: FinishedGood) => x.partNo || x.description;

  const patch = async (x: FinishedGood, body: Record<string, unknown>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update finished good.");
      setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...json } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update finished good.");
    } finally {
      setBusyId(null);
    }
  };

  // PATCH { id } toggles Active/Inactive; { id, status: "Void" } voids.
  const toggle = (x: FinishedGood) => patch(x, {}, `${label(x)} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidItem = async (x: FinishedGood) => {
    if (!(await customConfirm(`Void finished good "${label(x)}"? It will no longer be offered on new quotations, sales orders or invoices; existing documents keep it. This cannot be undone.`))) return;
    void patch(x, { status: "Void" }, `${label(x)} voided.`);
  };

  if (editing) {
    return (
      <FinishedGoodForm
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
      <Plus size={14} /> New Finished Good
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <PackageCheck size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Finished Good Profile</h1>
            <p className="text-xs text-slate-500">Products you sell, picked on quotations, sales orders, invoices and debit / credit notes. Only active items are offered.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All items" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by part no, description or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />
        <div className="flex items-center justify-end gap-2 border-b border-slate-100 px-4 py-1.5">
          <span className="text-[11px] font-medium text-slate-500">Sort by</span>
          <Segmented options={SORTS} value={sort} onChange={setSort} ariaLabel="Sort by" />
        </div>

        {firstLoad ? (
          <LoadingBlock label="Loading finished goods..." />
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
              title="No finished goods match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={PackageCheck} title="No finished goods yet." description="Add the products you quote and invoice." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Finished Good</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Remark</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Created</th>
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
                        <div className="flex min-w-0 max-w-[420px] items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                            <PackageCheck size={14} />
                          </span>
                          <div className="min-w-0">
                            <p className={`truncate font-mono text-[13px] font-semibold ${voided ? "text-slate-500 line-through" : x.partNo ? "text-slate-900" : "text-slate-300"}`} title={x.partNo || ""}>
                              {x.partNo || "No part no"}
                            </p>
                            <p className="truncate text-[11px] text-slate-500" title={x.description}>{x.description}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden max-w-[320px] px-3 py-2 md:table-cell">
                        <p className={`truncate text-xs ${x.remark ? "text-slate-600" : "text-slate-300"}`} title={x.remark || ""}>{x.remark || "—"}</p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 lg:table-cell">{fmtDate(x.createdAt)}</td>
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> finished goods
        </p>
      )}
    </div>
  );
}

function FinishedGoodForm({ item, onCancel, onSaved }: { item: FinishedGood | null; onCancel: () => void; onSaved: (saved: FinishedGood, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [partNo, setPartNo] = useState(item?.partNo ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [status, setStatus] = useState<"Active" | "Inactive">(item?.status === "Inactive" ? "Inactive" : "Active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEdit && !description.trim()) {
      setMissing(true);
      setError("Please fill: Description.");
      return;
    }

    // Part No and description are immutable, so they are only sent on create.
    const payload = isEdit
      ? { id: item!.id, remark: remark.trim(), status }
      : { partNo: partNo.trim() || null, description: description.trim(), remark: remark.trim(), status };

    setSaving(true);
    try {
      const res = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save finished good.");
      toast.success(isEdit ? "Finished good updated." : "Finished good created.");
      onSaved(json as FinishedGood, !isEdit);
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save finished good.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.partNo || item!.description : partNo.trim() || description.trim() || "New Finished Good";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <PackageCheck size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Finished Good Profile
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
              {isEdit ? "Save Changes" : "Create Finished Good"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={PackageCheck} tone="indigo" title="Finished good" description="Part No and description are locked once saved" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Part No" help={isEdit ? undefined : "Optional. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between font-mono`}>
                  <span className="truncate">{item!.partNo || "—"}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input value={partNo} onChange={(e) => setPartNo(e.target.value)} autoFocus placeholder="e.g. FG-1001" className={`${inputClass} font-mono`} />
              )}
            </Field>
            <Field label="Status" help={status === "Inactive" ? "Inactive items aren't offered on new documents." : undefined}>
              <Segmented options={["Active", "Inactive"] as const} value={status} onChange={setStatus} variant="primary" ariaLabel="Status" />
            </Field>
            <Field label="Description" required={!isEdit} error={missing ? "Required" : undefined} help={isEdit ? undefined : "Printed on quotations, sales orders and invoices. Must be unique."} className="sm:col-span-2">
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between`}>
                  <span className="truncate">{item!.description}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setMissing(false);
                  }}
                  placeholder="e.g. Fabricated Steel Bracket Assembly"
                  className={`${inputClass} ${missing ? "border-rose-300 bg-rose-50/40" : ""}`}
                />
              )}
            </Field>
          </div>
        </Card>

        <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed" className="xl:self-start">
          <textarea value={remark} onChange={(e) => setRemark(e.target.value)} autoFocus={isEdit} rows={5} placeholder="Optional notes about this item..." className={`${textareaClass} resize-y`} />
        </Card>
      </div>
    </form>
  );
}
