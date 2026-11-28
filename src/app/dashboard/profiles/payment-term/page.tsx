"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, CalendarClock, CalendarDays, Loader2, Lock, Pencil, Plus, Power, Save, SearchX, Star, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";
import type { PaymentTerm } from "@/lib/payment-terms";
import {
  createPaymentTermItem,
  getPaymentTermItems,
  setDefaultPaymentTermItem,
  togglePaymentTermStatus,
  updatePaymentTermItem,
  voidPaymentTermItem,
} from "./actions";

type ActionResult = { success: boolean; data?: unknown; error?: string };

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
const dueText = (days: number) => (days === 0 ? "Due on invoice date" : `Due ${days} day${days === 1 ? "" : "s"} after invoice date`);

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <Link href="/dashboard/profiles" className="hover:text-slate-600">Profiles</Link>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Payment Term Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Payment Term Profile</span>
      )}
    </nav>
  );
}

export default function PaymentTermPage() {
  const [items, setItems] = useState<PaymentTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a PaymentTerm = edit form. */
  const [editing, setEditing] = useState<PaymentTerm | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getPaymentTermItems();
    if (res.success && res.data) setItems(res.data as PaymentTerm[]);
    else setError(res.error || "Failed to load payment terms.");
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
    .filter((x) => !q || x.name.toLowerCase().includes(q) || (x.remark || "").toLowerCase().includes(q) || String(x.days) === q)
    .sort((a, b) => a.days - b.days || a.name.localeCompare(b.name));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const run = async (x: PaymentTerm, action: () => Promise<ActionResult>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error || "Failed to update payment term.");
      const saved = res.data as PaymentTerm | undefined;
      if (saved) {
        // Setting a default unsets any other, so mirror that locally.
        setItems((prev) => prev.map((y) => (y.id === saved.id ? saved : saved.isDefault ? { ...y, isDefault: false } : y)));
      }
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update payment term.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: PaymentTerm) => run(x, () => togglePaymentTermStatus(x.id), `${x.name} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const toggleDefault = (x: PaymentTerm) =>
    run(x, () => setDefaultPaymentTermItem(x.id, !x.isDefault), x.isDefault ? `${x.name} is no longer the default.` : `${x.name} is now the default payment term.`);
  const voidTerm = async (x: PaymentTerm) => {
    if (!(await customConfirm(`Void payment term ${x.name}? It will no longer be offered on new documents; existing documents keep it. This cannot be undone.`))) return;
    void run(x, () => voidPaymentTermItem(x.id), `${x.name} voided.`);
  };

  if (editing) {
    return (
      <PaymentTermForm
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
      <Plus size={14} /> New Payment Term
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <CalendarClock size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Payment Term Profile</h1>
            <p className="text-xs text-slate-500">Credit terms offered on quotations, sales orders, invoices and purchase orders. Only active terms are offered; the default one is pre-filled on new invoices.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All terms" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by term, days or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading payment terms..." />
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
              title="No payment terms match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={CalendarClock} title="No payment terms yet." description="Add the credit terms you offer, e.g. 30 Days." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Term</th>
                  <th className="px-3 py-2 text-right font-medium">Days</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Remark</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Created</th>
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
                        <div className="flex min-w-0 max-w-[300px] items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                            <CalendarClock size={13} />
                          </span>
                          <span className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.name}>
                            {x.name}
                          </span>
                          {x.isDefault && (
                            <Badge tone="amber" dot>
                              Default
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <span className="font-mono font-semibold tabular-nums text-slate-900">{x.days}</span>
                        <span className="ml-1 text-[11px] text-slate-400">{x.days === 1 ? "day" : "days"}</span>
                      </td>
                      <td className="hidden max-w-[260px] px-3 py-2 lg:table-cell">
                        <p className={`truncate text-xs ${x.remark ? "text-slate-600" : "text-slate-300"}`} title={x.remark || ""}>{x.remark || "—"}</p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 md:table-cell">{fmtDate(x.createdAt)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={x.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-4 py-2">
                        {!voided && (
                          <div className="flex items-center justify-end gap-1.5">
                            {(x.isDefault || x.status === "Active") && (
                              <button
                                type="button"
                                onClick={() => toggleDefault(x)}
                                disabled={busy}
                                className={buttonClass("secondary", "sm")}
                                title={x.isDefault ? "Remove as default" : "Pre-fill this term on new invoices"}
                              >
                                <Star size={12} className={x.isDefault ? "fill-amber-400 text-amber-500" : ""} />
                                <span className="hidden sm:inline">{x.isDefault ? "Unset default" : "Set default"}</span>
                              </button>
                            )}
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
                            <button type="button" onClick={() => voidTerm(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> payment terms
        </p>
      )}
    </div>
  );
}

function PaymentTermForm({ item, onCancel, onSaved }: { item: PaymentTerm | null; onCancel: () => void; onSaved: (saved: PaymentTerm, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [name, setName] = useState(item?.name ?? "");
  const [days, setDays] = useState(item ? String(item.days) : "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<"name" | "days">>(new Set());

  const clearMissing = (k: "name" | "days") => {
    if (missing.has(k)) setMissing((m) => new Set([...m].filter((x) => x !== k)));
  };
  const invalid = (k: "name" | "days") => (missing.has(k) ? "border-rose-300 bg-rose-50/40" : "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty: ["name" | "days", string][] = [];
    if (!isEdit && !name.trim()) empty.push(["name", "Term"]);
    if (!days.trim()) empty.push(["days", "Days"]);
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }

    const fd = new FormData();
    if (!isEdit) fd.set("name", name.trim());
    fd.set("days", String(parseInt(days, 10)));
    fd.set("remark", remark.trim());

    setSaving(true);
    const res: ActionResult = isEdit ? await updatePaymentTermItem(item!.id, fd) : await createPaymentTermItem(fd);
    if (res.success && res.data) {
      toast.success(isEdit ? "Payment term updated." : "Payment term created.");
      onSaved(res.data as PaymentTerm, !isEdit);
    } else {
      setError(res.error || "Failed to save payment term.");
      setSaving(false);
    }
  };

  const daysNum = days.trim() === "" ? null : parseInt(days, 10);
  const title = isEdit ? item!.name : name.trim() || "New Payment Term";
  const today = new Date();
  const due = daysNum === null ? null : new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysNum);

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <CalendarClock size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Payment Term Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
                {isEdit && item!.isDefault && <Badge tone="amber" dot size="md">Default</Badge>}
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
              {isEdit ? "Save Changes" : "Create Payment Term"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card icon={CalendarClock} tone="indigo" title="Payment term" description="Term name is locked once saved">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Term" required={!isEdit} error={missing.has("name") ? "Required" : undefined} help={isEdit ? undefined : "Shown on documents, e.g. 30 Days. Must be unique."}>
                {isEdit ? (
                  <div className={`${readOnlyClass} flex items-center justify-between`}>
                    <span className="truncate">{item!.name}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                  </div>
                ) : (
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearMissing("name");
                    }}
                    autoFocus
                    placeholder="e.g. 30 Days"
                    className={`${inputClass} ${invalid("name")}`}
                  />
                )}
              </Field>
              <Field label="Days" required error={missing.has("days") ? "Required" : undefined} help={daysNum === null ? "Whole days of credit; 0 for immediate payment." : dueText(daysNum) + "."}>
                <div className="relative">
                  <input
                    inputMode="numeric"
                    value={days}
                    autoFocus={isEdit}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || /^[0-9]{1,4}$/.test(v)) {
                        setDays(v);
                        clearMissing("days");
                      }
                    }}
                    placeholder="e.g. 30"
                    className={`${inputClass} pr-12 text-right font-mono tabular-nums ${invalid("days")}`}
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] font-medium text-slate-400">days</span>
                </div>
              </Field>
            </div>
          </Card>

          <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed">
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={4} placeholder="Optional notes about this term..." className={`${textareaClass} resize-y`} />
          </Card>
        </div>

        <Card icon={CalendarDays} tone="slate" title="Example" description="For an invoice dated today" className="xl:self-start">
          <dl className="space-y-1.5 text-[13px]">
            <div className="flex justify-between">
              <dt className="text-slate-500">Invoice date</dt>
              <dd className="tabular-nums text-slate-700">{fmtDate(today)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Credit</dt>
              <dd className="tabular-nums text-slate-700">{daysNum === null ? "—" : `${daysNum} ${daysNum === 1 ? "day" : "days"}`}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
              <dt className="text-slate-700">Due date</dt>
              <dd className="tabular-nums text-slate-900">{due ? fmtDate(due) : "—"}</dd>
            </div>
          </dl>
        </Card>
      </div>
    </form>
  );
}
