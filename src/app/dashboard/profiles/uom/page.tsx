"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Loader2, Lock, Pencil, Plus, Power, Ruler, Save, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type UomItem = {
  id: string;
  /** Immutable once saved, e.g. "PCS". */
  uomName: string;
  remarks: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const API = "/api/profiles/uom";

/** Common units, offered as one-click picks on the create form. */
const COMMON = ["PCS", "NOS", "SET", "KG", "MT", "MTR", "MM", "SQM", "LTR", "BOX", "ROLL", "LOT"];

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
          <button type="button" onClick={onRoot} className="hover:text-slate-600">UOM Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">UOM Profile</span>
      )}
    </nav>
  );
}

export default function UomProfilePage() {
  const [items, setItems] = useState<UomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a UomItem = edit form. */
  const [editing, setEditing] = useState<UomItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load units of measure.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load units of measure.");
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
    .filter((x) => !q || x.uomName.toLowerCase().includes(q) || (x.remarks || "").toLowerCase().includes(q))
    .sort((a, b) => a.uomName.localeCompare(b.uomName));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const patch = async (x: UomItem, body: Record<string, unknown>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update UOM.");
      setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...json } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update UOM.");
    } finally {
      setBusyId(null);
    }
  };

  // PATCH { id } toggles Active/Inactive; { id, status: "Void" } voids.
  const toggle = (x: UomItem) => patch(x, {}, `${x.uomName} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidItem = async (x: UomItem) => {
    if (!(await customConfirm(`Void UOM ${x.uomName}? It will no longer be offered on new documents; existing documents keep it. This cannot be undone.`))) return;
    void patch(x, { status: "Void" }, `${x.uomName} voided.`);
  };

  if (editing) {
    return (
      <UomForm
        item={editing === "new" ? null : editing}
        existing={items.map((x) => x.uomName.toUpperCase())}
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
      <Plus size={14} /> New UOM
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Ruler size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">UOM Profile</h1>
            <p className="text-xs text-slate-500">Units of measure used on sales orders, invoices, purchase orders, delivery orders and certificates. Only active units are offered.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All units" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by UOM or remarks..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading units of measure..." />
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
              title="No units match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Ruler} title="No units of measure yet." description="Add the units you trade in, e.g. PCS, KG or MTR." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">UOM</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Remarks</th>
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
                        <span
                          className={`inline-flex h-7 min-w-[3rem] items-center justify-center rounded-lg px-2 font-mono text-xs font-semibold ring-1 ring-inset ${
                            voided ? "bg-slate-50 text-slate-500 line-through ring-slate-200" : "bg-indigo-50 text-indigo-700 ring-indigo-600/15"
                          }`}
                          title={x.uomName}
                        >
                          {x.uomName}
                        </span>
                      </td>
                      <td className="hidden max-w-[420px] px-3 py-2 md:table-cell">
                        <p className={`truncate text-xs ${x.remarks ? "text-slate-600" : "text-slate-300"}`} title={x.remarks || ""}>{x.remarks || "—"}</p>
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> units
        </p>
      )}
    </div>
  );
}

function UomForm({
  item,
  existing,
  onCancel,
  onSaved,
}: {
  item: UomItem | null;
  /** Upper-cased names already on file, so the quick picks can grey them out. */
  existing: string[];
  onCancel: () => void;
  onSaved: (saved: UomItem, isNew: boolean) => void;
}) {
  const isEdit = !!item;
  const [uomName, setUomName] = useState(item?.uomName ?? "");
  const [remarks, setRemarks] = useState(item?.remarks ?? "");
  const [status, setStatus] = useState<"Active" | "Inactive">(item?.status === "Inactive" ? "Inactive" : "Active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = uomName.trim();
    if (!isEdit && !name) {
      setMissing(true);
      setError("Please fill: UOM Name.");
      return;
    }

    // uomName is immutable, so it is only sent on create.
    const payload = isEdit ? { id: item!.id, remarks: remarks.trim(), status } : { uomName: name, remarks: remarks.trim(), status };

    setSaving(true);
    try {
      const res = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save UOM.");
      toast.success(isEdit ? "UOM updated." : "UOM created.");
      onSaved(json as UomItem, !isEdit);
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save UOM.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.uomName : uomName.trim() || "New UOM";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Ruler size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> UOM Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
              {isEdit && (
                <p className="text-[11px] text-slate-400">
                  Created {fmtDate(item!.createdAt)} · Updated {fmtDate(item!.updatedAt)}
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
              {isEdit ? "Save Changes" : "Create UOM"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Ruler} tone="indigo" title="Unit of measure" description="The UOM name is locked once saved" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="UOM Name" required={!isEdit} error={missing ? "Required" : undefined} help={isEdit ? undefined : "Short code printed on documents, e.g. PCS. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between font-mono`}>
                  <span className="truncate">{item!.uomName}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input
                  value={uomName}
                  onChange={(e) => {
                    setUomName(e.target.value);
                    setMissing(false);
                  }}
                  autoFocus
                  maxLength={20}
                  placeholder="e.g. PCS"
                  className={`${inputClass} font-mono ${missing ? "border-rose-300 bg-rose-50/40" : ""}`}
                />
              )}
            </Field>
            <Field label="Status" help={status === "Inactive" ? "Inactive units aren't offered on new documents." : undefined}>
              <Segmented options={["Active", "Inactive"] as const} value={status} onChange={setStatus} variant="primary" ariaLabel="Status" />
            </Field>
          </div>

          {!isEdit && (
            <div className="mt-4">
              <p className="mb-1.5 text-[11px] font-medium text-slate-500">Quick pick</p>
              <div className="flex flex-wrap gap-1.5">
                {COMMON.map((code) => {
                  const taken = existing.includes(code);
                  const active = uomName.trim().toUpperCase() === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      disabled={taken}
                      onClick={() => {
                        setUomName(code);
                        setMissing(false);
                      }}
                      title={taken ? `${code} is already on file` : code}
                      className={`h-7 rounded-md px-2 font-mono text-xs font-semibold ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        active ? "bg-indigo-600 text-white ring-indigo-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:ring-indigo-200"
                      }`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        <Card icon={StickyNote} tone="slate" title="Remarks" description="Internal note, not printed" className="xl:self-start">
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} autoFocus={isEdit} rows={5} placeholder="Optional, e.g. Pieces / Numbers..." className={`${textareaClass} resize-y`} />
        </Card>
      </div>
    </form>
  );
}
