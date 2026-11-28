"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Landmark, Loader2, Pencil, Plus, Power, Save, SearchX, Star, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, StatusBadge, buttonClass, inputClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type BankItem = {
  id: string;
  bankName: string;
  accountName: string;
  accountNo: string;
  /** Holds the IFSC code (printed as "IFSC" on invoices). */
  swiftCode: string | null;
  /** Holds the branch name. */
  branchCode: string | null;
  remark: string | null;
  /** Pre-selected on new invoices; at most one account is the default. */
  isDefault: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type FormState = { bankName: string; accountName: string; accountNo: string; swiftCode: string; branchCode: string; remark: string };

const EMPTY: FormState = { bankName: "", accountName: "", accountNo: "", swiftCode: "", branchCode: "", remark: "" };
const REQUIRED: [keyof FormState, string][] = [
  ["bankName", "Bank Name"],
  ["accountName", "Account Name"],
  ["accountNo", "Account No"],
];

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const API = "/api/profiles/bank";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Bank Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Bank Profile</span>
      )}
    </nav>
  );
}

export default function BankProfilePage() {
  const [items, setItems] = useState<BankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a BankItem = edit form. */
  const [editing, setEditing] = useState<BankItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load bank accounts.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load bank accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const b of items) {
      if (b.status === "Void") c.Void += 1;
      else {
        c.All += 1;
        if (b.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [items]);

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((b) => (tab === "All" ? b.status !== "Void" : tab === "Inactive" ? b.status !== "Active" && b.status !== "Void" : b.status === tab))
    .filter((b) => !q || [b.bankName, b.accountName, b.accountNo, b.swiftCode, b.branchCode].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => a.bankName.localeCompare(b.bankName) || a.accountNo.localeCompare(b.accountNo));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const patchStatus = async (b: BankItem, body: Record<string, unknown>, done: string) => {
    setBusyId(b.id);
    try {
      const res = await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.id, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update status.");
      // Setting a default unsets any other, so mirror that locally.
      setItems((prev) =>
        prev.map((x) => (x.id === b.id ? { ...x, ...json } : json.isDefault === true ? { ...x, isDefault: false } : x))
      );
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (b: BankItem) => patchStatus(b, {}, `${b.bankName} ${b.accountNo} is now ${b.status === "Active" ? "Inactive" : "Active"}.`);
  const toggleDefault = (b: BankItem) =>
    patchStatus(
      b,
      { isDefault: !b.isDefault },
      b.isDefault ? `${b.bankName} ${b.accountNo} is no longer the default.` : `${b.bankName} ${b.accountNo} is now the default bank account.`
    );
  const voidBank = async (b: BankItem) => {
    if (!(await customConfirm(`Void ${b.bankName} account ${b.accountNo}? It will no longer be offered on invoices or notes. This cannot be undone.`))) return;
    void patchStatus(b, { status: "Void" }, `${b.bankName} ${b.accountNo} voided.`);
  };

  if (editing) {
    return (
      <BankForm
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
      <Plus size={14} /> New Bank Account
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Landmark size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Bank Profile</h1>
            <p className="text-xs text-slate-500">Bank accounts printed on invoices and debit / credit notes. Only active accounts are offered; the default one is pre-filled on new invoices.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All accounts" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by bank, account name, account no, IFSC or branch..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading bank accounts..." />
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
              title="No bank accounts match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Landmark} title="No bank accounts yet." description="Add the account customers should pay into." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Bank</th>
                  <th className="px-3 py-2 font-medium">Account</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">IFSC / Branch</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Remark</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((b) => {
                  const voided = b.status === "Void";
                  const busy = busyId === b.id;
                  return (
                    <tr key={b.id} className={`group align-top transition-colors ${voided ? "opacity-60" : "hover:bg-indigo-50/40"}`}>
                      <td className="py-2 pl-4 pr-3">
                        <div className="flex min-w-0 max-w-[260px] items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                            <Landmark size={13} />
                          </span>
                          <span className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={b.bankName}>
                            {b.bankName}
                          </span>
                          {b.isDefault && (
                            <Badge tone="amber" dot>
                              Default
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <p className="whitespace-nowrap font-mono text-[13px] font-semibold text-slate-900">{b.accountNo}</p>
                        <p className="max-w-[220px] truncate text-[11px] text-slate-500" title={b.accountName}>{b.accountName}</p>
                      </td>
                      <td className="hidden px-3 py-2 text-xs md:table-cell">
                        <p className={`font-mono ${b.swiftCode ? "text-slate-700" : "text-slate-300"}`}>{b.swiftCode || "—"}</p>
                        <p className="max-w-[180px] truncate text-[11px] text-slate-400" title={b.branchCode || ""}>{b.branchCode || ""}</p>
                      </td>
                      <td className="hidden max-w-[240px] px-3 py-2 lg:table-cell">
                        <p className={`truncate text-xs ${b.remark ? "text-slate-600" : "text-slate-300"}`} title={b.remark || ""}>{b.remark || "—"}</p>
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={b.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-4 py-2">
                        {!voided && (
                          <div className="flex items-center justify-end gap-1.5">
                            {(b.isDefault || b.status === "Active") && (
                              <button
                                type="button"
                                onClick={() => toggleDefault(b)}
                                disabled={busy}
                                className={buttonClass("secondary", "sm")}
                                title={b.isDefault ? "Remove as default" : "Pre-fill this account on new invoices"}
                              >
                                <Star size={12} className={b.isDefault ? "fill-amber-400 text-amber-500" : ""} />
                                <span className="hidden sm:inline">{b.isDefault ? "Unset default" : "Set default"}</span>
                              </button>
                            )}
                            <button type="button" onClick={() => setEditing(b)} className={buttonClass("secondary", "sm")}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(b)}
                              disabled={busy}
                              className={buttonClass(b.status === "Active" ? "warn" : "success", "sm")}
                              title={b.status === "Active" ? "Deactivate" : "Activate"}
                            >
                              <Power size={12} />
                              <span className="hidden sm:inline">{b.status === "Active" ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button type="button" onClick={() => voidBank(b)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> bank accounts
        </p>
      )}
    </div>
  );
}

function BankForm({ item, onCancel, onSaved }: { item: BankItem | null; onCancel: () => void; onSaved: (saved: BankItem, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [form, setForm] = useState<FormState>(
    item
      ? {
          bankName: item.bankName,
          accountName: item.accountName,
          accountNo: item.accountNo,
          swiftCode: item.swiftCode ?? "",
          branchCode: item.branchCode ?? "",
          remark: item.remark ?? "",
        }
      : EMPTY
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<keyof FormState>>(new Set());

  const bind = (key: keyof FormState, base = inputClass) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = e.target.value;
      setForm((prev) => ({ ...prev, [key]: value }));
      if (missing.has(key)) setMissing((m) => new Set([...m].filter((k) => k !== key)));
    },
    className: `${base} ${missing.has(key) ? "border-rose-300 bg-rose-50/40" : ""}`,
  });
  const err = (key: keyof FormState) => (missing.has(key) ? "Required" : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty = REQUIRED.filter(([k]) => !form[k].trim());
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }
    const payload = {
      ...(isEdit ? { id: item!.id } : {}),
      bankName: form.bankName.trim(),
      accountName: form.accountName.trim(),
      accountNo: form.accountNo.trim(),
      swiftCode: form.swiftCode.trim().toUpperCase() || null,
      branchCode: form.branchCode.trim() || null,
      remark: form.remark.trim() || null,
    };

    setSaving(true);
    try {
      const res = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save bank account.");
      toast.success(isEdit ? "Bank account updated." : "Bank account created.");
      onSaved(json as BankItem, !isEdit);
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save bank account.");
      setSaving(false);
    }
  };

  const title = form.bankName.trim() || (isEdit ? item!.bankName : "New Bank Account");

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Landmark size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Bank Profile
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
              {isEdit ? "Save Changes" : "Create Account"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Landmark} tone="indigo" title="Bank account" description="Printed in the payment block of invoices and notes" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Bank Name" required error={err("bankName")}>
              <input {...bind("bankName")} autoFocus={!isEdit} placeholder="e.g. ICICI Bank" />
            </Field>
            <Field label="Account Name" required error={err("accountName")}>
              <input {...bind("accountName")} placeholder="e.g. Vision One Pvt Ltd" />
            </Field>
            <Field label="Account No" required error={err("accountNo")} help="Must be unique.">
              <input {...bind("accountNo", `${inputClass} font-mono`)} placeholder="e.g. 123456789012" />
            </Field>
            <Field label="IFSC Code">
              <input {...bind("swiftCode", `${inputClass} font-mono uppercase`)} placeholder="e.g. ICIC0007934" />
            </Field>
            <Field label="Branch" className="sm:col-span-2">
              <input {...bind("branchCode")} placeholder="e.g. Ranipet Branch" />
            </Field>
          </div>
        </Card>

        <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed" className="xl:self-start">
          <textarea {...bind("remark", `${textareaClass} resize-y`)} rows={5} placeholder="Optional notes about this account..." />
        </Card>
      </div>
    </form>
  );
}
