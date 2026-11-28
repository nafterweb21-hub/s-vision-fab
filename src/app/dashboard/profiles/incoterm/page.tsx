"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, BookOpen, Ban, Globe2, Loader2, Lock, Pencil, Plus, Power, Save, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type IncotermItem = {
  id: string;
  /** Immutable once saved, e.g. "FOB". */
  incoterm: string;
  remark: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};

/** Incoterms 2020 — offered as one-click picks on the create form. */
const STANDARD: { code: string; name: string; note: string }[] = [
  { code: "EXW", name: "Ex Works", note: "Buyer collects from the seller's premises and bears all costs and risk from there." },
  { code: "FCA", name: "Free Carrier", note: "Seller hands the goods, export-cleared, to the buyer's carrier at a named place." },
  { code: "CPT", name: "Carriage Paid To", note: "Seller pays carriage to the destination; risk passes when goods reach the first carrier." },
  { code: "CIP", name: "Carriage and Insurance Paid To", note: "As CPT, plus the seller insures the goods to the destination." },
  { code: "DAP", name: "Delivered at Place", note: "Seller delivers to the named destination, ready for unloading; buyer clears import." },
  { code: "DPU", name: "Delivered at Place Unloaded", note: "As DAP, but the seller also unloads at the destination." },
  { code: "DDP", name: "Delivered Duty Paid", note: "Seller delivers to the destination and pays import duties and taxes." },
  { code: "FAS", name: "Free Alongside Ship", note: "Sea only. Seller places goods alongside the vessel at the port of shipment." },
  { code: "FOB", name: "Free on Board", note: "Sea only. Risk passes once the goods are on board the vessel at the port of shipment." },
  { code: "CFR", name: "Cost and Freight", note: "Sea only. Seller pays freight to the destination port; risk passes on board." },
  { code: "CIF", name: "Cost, Insurance and Freight", note: "Sea only. As CFR, plus the seller insures the goods to the destination port." },
];
const standardFor = (code: string) => STANDARD.find((s) => s.code === code.trim().slice(0, 3).toUpperCase());

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const API = "/api/profiles/incoterm";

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
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Incoterm Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Incoterm Profile</span>
      )}
    </nav>
  );
}

export default function IncotermProfilePage() {
  const [items, setItems] = useState<IncotermItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; an IncotermItem = edit form. */
  const [editing, setEditing] = useState<IncotermItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load incoterms.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load incoterms.");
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
    .filter((x) => !q || [x.incoterm, x.remark, standardFor(x.incoterm)?.name].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => a.incoterm.localeCompare(b.incoterm));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const send = async (x: IncotermItem, init: RequestInit, next: Partial<IncotermItem>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await fetch(`${API}/${x.id}`, { ...init, headers: { "Content-Type": "application/json" } });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update incoterm.");
      setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...next } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update incoterm.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: IncotermItem) => {
    const status = x.status === "Active" ? "Inactive" : "Active";
    return send(x, { method: "PATCH", body: JSON.stringify({ status }) }, { status }, `${x.incoterm} is now ${status}.`);
  };
  const voidIncoterm = async (x: IncotermItem) => {
    if (!(await customConfirm(`Void incoterm ${x.incoterm}? It will be kept for audit but can no longer be used. This cannot be undone.`))) return;
    // DELETE on this route voids the record (no hard delete).
    void send(x, { method: "DELETE" }, { status: "Void" }, `${x.incoterm} voided.`);
  };

  if (editing) {
    return (
      <IncotermForm
        item={editing === "new" ? null : editing}
        existing={items.map((x) => x.incoterm.toUpperCase())}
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
      <Plus size={14} /> New Incoterm
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Globe2 size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Incoterm Profile</h1>
            <p className="text-xs text-slate-500">International commercial terms (Incoterms 2020) used on sales and purchase documents.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All incoterms" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by incoterm, name or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading incoterms..." />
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
              title="No incoterms match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Globe2} title="No incoterms yet." description="Add the terms you trade on, e.g. EXW, FOB or CIF." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Incoterm</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Remark</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Updated</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((x) => {
                  const voided = x.status === "Void";
                  const busy = busyId === x.id;
                  const std = standardFor(x.incoterm);
                  return (
                    <tr key={x.id} className={`group transition-colors ${voided ? "opacity-60" : "hover:bg-indigo-50/40"}`}>
                      <td className="py-2 pl-4 pr-3">
                        <div className="flex min-w-0 max-w-[340px] items-center gap-2.5">
                          <span className="inline-flex h-7 min-w-[2.75rem] shrink-0 items-center justify-center rounded-lg bg-indigo-50 px-1.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
                            {std ? std.code : x.incoterm.slice(0, 4).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.incoterm}>
                              {x.incoterm}
                            </p>
                            {std && <p className="truncate text-[11px] text-slate-400">{std.name}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="hidden max-w-[300px] px-3 py-2 lg:table-cell">
                        <p className={`truncate text-xs ${x.remark ? "text-slate-600" : "text-slate-300"}`} title={x.remark || ""}>{x.remark || "—"}</p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 md:table-cell">{fmtDate(x.updatedAt)}</td>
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
                            <button type="button" onClick={() => voidIncoterm(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> incoterms
        </p>
      )}
    </div>
  );
}

function IncotermForm({
  item,
  existing,
  onCancel,
  onSaved,
}: {
  item: IncotermItem | null;
  /** Upper-cased codes already on file, so the quick picks can grey them out. */
  existing: string[];
  onCancel: () => void;
  onSaved: (saved: IncotermItem, isNew: boolean) => void;
}) {
  const isEdit = !!item;
  const [incoterm, setIncoterm] = useState(item?.incoterm ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [status, setStatus] = useState<"Active" | "Inactive">(item?.status === "Inactive" ? "Inactive" : "Active");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = incoterm.trim();
    if (!code) {
      setMissing(true);
      setError("Please fill: Incoterm.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `${API}/${item!.id}` : API, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ incoterm: code, remark: remark.trim() || null, status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save incoterm.");
      toast.success(isEdit ? "Incoterm updated." : "Incoterm created.");
      onSaved(json.data as IncotermItem, !isEdit);
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save incoterm.");
      setSaving(false);
    }
  };

  const std = standardFor(incoterm);
  const title = isEdit ? item!.incoterm : incoterm.trim() || "New Incoterm";

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Globe2 size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Incoterm Profile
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
              {isEdit ? "Save Changes" : "Create Incoterm"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card icon={Globe2} tone="indigo" title="Incoterm" description="The incoterm is locked once saved">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Incoterm" required={!isEdit} error={missing ? "Required" : undefined} help={isEdit ? undefined : "A standard code, optionally with a place, e.g. FOB Chennai. Must be unique."}>
                {isEdit ? (
                  <div className={`${readOnlyClass} flex items-center justify-between`}>
                    <span className="truncate font-mono">{item!.incoterm}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                  </div>
                ) : (
                  <input
                    value={incoterm}
                    onChange={(e) => {
                      setIncoterm(e.target.value);
                      setMissing(false);
                    }}
                    autoFocus
                    maxLength={60}
                    placeholder="e.g. FOB"
                    className={`${inputClass} font-mono ${missing ? "border-rose-300 bg-rose-50/40" : ""}`}
                  />
                )}
              </Field>
              <Field label="Status">
                <Segmented options={["Active", "Inactive"] as const} value={status} onChange={setStatus} variant="primary" ariaLabel="Status" />
              </Field>
            </div>

            {!isEdit && (
              <div className="mt-4">
                <p className="mb-1.5 text-[11px] font-medium text-slate-500">Quick pick — Incoterms 2020</p>
                <div className="flex flex-wrap gap-1.5">
                  {STANDARD.map((s) => {
                    const taken = existing.includes(s.code);
                    const active = incoterm.trim().toUpperCase() === s.code;
                    return (
                      <button
                        key={s.code}
                        type="button"
                        disabled={taken}
                        onClick={() => {
                          setIncoterm(s.code);
                          setMissing(false);
                        }}
                        title={taken ? `${s.code} is already on file` : s.name}
                        className={`h-7 rounded-md px-2 font-mono text-xs font-semibold ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                          active ? "bg-indigo-600 text-white ring-indigo-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:ring-indigo-200"
                        }`}
                      >
                        {s.code}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed">
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={4} placeholder="Optional notes, e.g. named port or when to use this term..." className={`${textareaClass} resize-y`} />
          </Card>
        </div>

        <Card icon={BookOpen} tone="slate" title="About this term" description="Incoterms 2020 reference" className="xl:self-start">
          {std ? (
            <div className="space-y-1">
              <p className="text-[13px] font-semibold text-slate-800">
                <span className="font-mono">{std.code}</span> — {std.name}
              </p>
              <p className="text-xs leading-relaxed text-slate-600">{std.note}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Enter or pick a standard code to see what it means.</p>
          )}
        </Card>
      </div>
    </form>
  );
}
