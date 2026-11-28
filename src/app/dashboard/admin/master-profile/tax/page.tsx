"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Calculator, Loader2, Lock, Pencil, Percent, Plus, Power, Save, SearchX } from "lucide-react";
import { Badge, Card, EmptyState, Field, StatusBadge, buttonClass, inputClass, readOnlyClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";
import { createTaxProfile, getTaxProfiles, toggleTaxProfileStatus, updateTaxProfileRate, voidTaxProfile } from "./actions";

type TaxItem = {
  id: string;
  /** Immutable once saved, e.g. "GST @ 18%". */
  taxType: string;
  /** Percentage, up to 3 decimals. */
  taxRate: number;
  status: string;
  createdAt: string | Date;
  updatedAt: string | Date;
};

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const fmtRate = (n: number) => `${Number(n).toFixed(3)}%`;
const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
const fmtMoney = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <Link href="/dashboard/profiles" className="hover:text-slate-600">Master Profiles</Link>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Tax Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Tax Profile</span>
      )}
    </nav>
  );
}

export default function TaxProfilePage() {
  const [items, setItems] = useState<TaxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a TaxItem = edit form. */
  const [editing, setEditing] = useState<TaxItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getTaxProfiles();
    if (res.success && res.data) setItems(res.data as TaxItem[]);
    else setError(res.error || "Failed to load tax profiles.");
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
    .filter((x) => !q || x.taxType.toLowerCase().includes(q) || String(x.taxRate).includes(q))
    .sort((a, b) => a.taxRate - b.taxRate || a.taxType.localeCompare(b.taxType));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const run = async (x: TaxItem, action: () => Promise<{ success: boolean; data?: unknown; error?: string }>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error || "Failed to update tax profile.");
      if (res.data) setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...(res.data as TaxItem) } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update tax profile.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: TaxItem) => run(x, () => toggleTaxProfileStatus(x.id), `${x.taxType} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidTax = async (x: TaxItem) => {
    if (!(await customConfirm(`Void ${x.taxType}? It will no longer be offered on new documents; existing documents keep it. This cannot be undone.`))) return;
    void run(x, () => voidTaxProfile(x.id), `${x.taxType} voided.`);
  };

  if (editing) {
    return (
      <TaxForm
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
      <Plus size={14} /> New Tax Profile
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Percent size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Tax Profile</h1>
            <p className="text-xs text-slate-500">Tax rates applied on quotations, sales orders, invoices, purchase orders and goods receipts. Only active rates are offered.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All tax rates" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by tax type or rate..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading tax profiles..." />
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
              title="No tax profiles match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Percent} title="No tax profiles yet." description="Add the tax rates your documents use, e.g. GST @ 18%." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Tax Type</th>
                  <th className="px-3 py-2 text-right font-medium">Rate</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Created</th>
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
                            <Percent size={13} />
                          </span>
                          <span className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.taxType}>
                            {x.taxType}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">{fmtRate(x.taxRate)}</td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 md:table-cell">{fmtDate(x.createdAt)}</td>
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
                            <button type="button" onClick={() => voidTax(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> tax profiles
        </p>
      )}
    </div>
  );
}

function TaxForm({ item, onCancel, onSaved }: { item: TaxItem | null; onCancel: () => void; onSaved: (saved: TaxItem, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [taxType, setTaxType] = useState(item?.taxType ?? "");
  const [taxRate, setTaxRate] = useState(item ? Number(item.taxRate).toFixed(3) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<"taxType" | "taxRate">>(new Set());

  const clearMissing = (k: "taxType" | "taxRate") => {
    if (missing.has(k)) setMissing((m) => new Set([...m].filter((x) => x !== k)));
  };
  const invalid = (k: "taxType" | "taxRate") => (missing.has(k) ? "border-rose-300 bg-rose-50/40" : "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const type = taxType.trim();
    const rate = Number(taxRate);
    const empty: ["taxType" | "taxRate", string][] = [];
    if (!isEdit && !type) empty.push(["taxType", "Tax Type"]);
    if (!taxRate.trim()) empty.push(["taxRate", "Tax Rate"]);
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      setMissing(new Set(["taxRate"]));
      setError("Tax rate must be a percentage between 0 and 100.");
      return;
    }

    setSaving(true);
    const res = isEdit ? await updateTaxProfileRate(item!.id, rate) : await createTaxProfile({ taxType: type, taxRate: rate });
    if (res.success && res.data) {
      toast.success(isEdit ? "Tax rate updated." : "Tax profile created.");
      onSaved(res.data as TaxItem, !isEdit);
    } else {
      setError(res.error || "Failed to save tax profile.");
      setSaving(false);
    }
  };

  const rateNum = Number(taxRate);
  const rateOk = taxRate.trim() !== "" && Number.isFinite(rateNum) && rateNum >= 0;
  const title = isEdit ? item!.taxType : taxType.trim() || "New Tax Profile";
  const sample = 10000;

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Percent size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Tax Profile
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
              {isEdit ? "Save Changes" : "Create Tax Profile"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Percent} tone="indigo" title="Tax rate" description="Tax type is locked once saved; only the rate can change" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Tax Type" required={!isEdit} error={missing.has("taxType") ? "Required" : undefined} help={isEdit ? undefined : "Shown on documents, e.g. GST @ 18%. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between`}>
                  <span className="truncate">{item!.taxType}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input
                  value={taxType}
                  onChange={(e) => {
                    setTaxType(e.target.value);
                    clearMissing("taxType");
                  }}
                  autoFocus
                  placeholder="e.g. GST @ 18%"
                  className={`${inputClass} ${invalid("taxType")}`}
                />
              )}
            </Field>
            <Field label="Tax Rate" required error={missing.has("taxRate") ? "Required" : undefined} help="Percentage, up to 3 decimals.">
              <div className="relative">
                <input
                  inputMode="decimal"
                  value={taxRate}
                  autoFocus={isEdit}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || /^[0-9]*\.?[0-9]{0,3}$/.test(v)) {
                      setTaxRate(v);
                      clearMissing("taxRate");
                    }
                  }}
                  onBlur={() => {
                    const n = Number(taxRate);
                    if (taxRate && Number.isFinite(n)) setTaxRate(n.toFixed(3));
                  }}
                  placeholder="e.g. 18.000"
                  className={`${inputClass} pr-8 text-right font-mono tabular-nums ${invalid("taxRate")}`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[12px] font-medium text-slate-400">%</span>
              </div>
            </Field>
          </div>
          {isEdit && (
            <p className="mt-3 text-[11px] text-slate-500">Changing the rate affects new documents only. Documents already saved keep the rate they were created with.</p>
          )}
        </Card>

        <Card icon={Calculator} tone="slate" title="Example" description={`On a taxable amount of ₹${fmtMoney(sample)}`} className="xl:self-start">
          <dl className="space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-slate-500">Taxable</dt>
              <dd className="font-mono tabular-nums text-slate-700">₹{fmtMoney(sample)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Tax {rateOk ? `@ ${fmtRate(rateNum)}` : ""}</dt>
              <dd className="font-mono tabular-nums text-slate-700">{rateOk ? `₹${fmtMoney((sample * rateNum) / 100)}` : "—"}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
              <dt className="text-slate-700">Total</dt>
              <dd className="font-mono tabular-nums text-slate-900">{rateOk ? `₹${fmtMoney(sample + (sample * rateNum) / 100)}` : "—"}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </form>
  );
}
