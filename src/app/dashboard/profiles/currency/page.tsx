"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Coins, Loader2, Lock, Pencil, Plus, Power, Save, Scale, SearchX, Star } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, checkboxClass, inputClass, readOnlyClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

type RoundingMode = "EXACT" | "UP" | "DOWN";

type CurrencyItem = {
  id: string;
  code: string;
  name: string;
  /** Prisma Decimal — arrives as a string (or number). Units of base currency (INR) per 1 unit. */
  exchangeRate: string | number;
  /** Exactly one currency is the default; it cannot be deactivated or voided. */
  isDefault: boolean;
  roundingMode: RoundingMode;
  status: string;
  createdAt: string;
  updatedAt: string;
};

type FormState = { code: string; name: string; exchangeRate: string; roundingMode: RoundingMode; isDefault: boolean };

const EMPTY: FormState = { code: "", name: "", exchangeRate: "", roundingMode: "EXACT", isDefault: false };

const ROUNDING: { value: RoundingMode; label: string; help: string }[] = [
  { value: "EXACT", label: "Exact", help: "Totals are kept as calculated." },
  { value: "UP", label: "Round up", help: "Totals are rounded up to the next whole unit." },
  { value: "DOWN", label: "Round down", help: "Totals are rounded down to the whole unit." },
];
const roundingLabel = (m: string) => ROUNDING.find((r) => r.value === m)?.label ?? m;

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const API = "/api/profiles/currency";

const fmtRate = (v: string | number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(3) : String(v);
};
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <Link href="/dashboard/profiles" className="hover:text-slate-600">Profiles</Link>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Currency Profile</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Currency Profile</span>
      )}
    </nav>
  );
}

export default function CurrencyProfilePage() {
  const [items, setItems] = useState<CurrencyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a CurrencyItem = edit form. */
  const [editing, setEditing] = useState<CurrencyItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(API);
      if (!res.ok) throw new Error("Failed to load currencies.");
      setItems(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load currencies.");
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
    .filter((x) => !q || [x.code, x.name].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.code.localeCompare(b.code));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const mutate = async (x: CurrencyItem, method: "PATCH" | "PUT", body: Record<string, unknown>, done: string, reload = false) => {
    setBusyId(x.id);
    try {
      const res = await fetch(API, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: x.id, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update currency.");
      if (reload) await load();
      else setItems((prev) => prev.map((y) => (y.id === x.id ? { ...y, ...json } : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update currency.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: CurrencyItem) => mutate(x, "PATCH", {}, `${x.code} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  // Setting a default unsets the previous one server-side, so reload to pick that up.
  const makeDefault = (x: CurrencyItem) => mutate(x, "PUT", { isDefault: true }, `${x.code} is now the default currency.`, true);
  const voidCurrency = async (x: CurrencyItem) => {
    if (!(await customConfirm(`Void ${x.code} (${x.name})? It will no longer be offered on new documents. This cannot be undone.`))) return;
    void mutate(x, "PATCH", { status: "Void" }, `${x.code} voided.`);
  };

  if (editing) {
    return (
      <CurrencyForm
        item={editing === "new" ? null : editing}
        isFirst={items.length === 0}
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
      <Plus size={14} /> New Currency
    </button>
  );
  const firstLoad = loading && items.length === 0;
  const defaultCurrency = items.find((x) => x.isDefault);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Coins size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Currency Profile</h1>
            <p className="text-xs text-slate-500">
              Currency codes and their exchange rate against INR. The latest rate is applied to new documents; the default currency is pre-selected.
              {defaultCurrency && (
                <>
                  {" "}Default: <span className="font-medium text-slate-700">{defaultCurrency.code}</span>.
                </>
              )}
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
        label={(t) => (t === "All" ? "All currencies" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by currency code or name..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading currencies..." />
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
              title="No currencies match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Coins} title="No currencies yet." description="The first currency you add becomes the default." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Currency</th>
                  <th className="px-3 py-2 text-right font-medium">Exchange Rate (INR)</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Rounding</th>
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
                        <div className="flex min-w-0 max-w-[300px] items-center gap-2.5">
                          <span className="inline-flex h-7 min-w-[2.75rem] shrink-0 items-center justify-center rounded-lg bg-indigo-50 px-1.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
                            {x.code}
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
                        <span className="font-mono font-semibold tabular-nums text-slate-900">{fmtRate(x.exchangeRate)}</span>
                        <p className="text-[11px] text-slate-400">per 1 {x.code}</p>
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-slate-600 md:table-cell">{roundingLabel(x.roundingMode)}</td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 lg:table-cell">{fmtDate(x.updatedAt)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={x.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-4 py-2">
                        {!voided && (
                          <div className="flex items-center justify-end gap-1.5">
                            {!x.isDefault && x.status === "Active" && (
                              <button
                                type="button"
                                onClick={() => makeDefault(x)}
                                disabled={busy}
                                className={buttonClass("secondary", "sm")}
                                title="Pre-select this currency on new documents"
                              >
                                <Star size={12} />
                                <span className="hidden sm:inline">Set default</span>
                              </button>
                            )}
                            <button type="button" onClick={() => setEditing(x)} className={buttonClass("secondary", "sm")}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(x)}
                              disabled={busy || (x.isDefault && x.status === "Active")}
                              className={buttonClass(x.status === "Active" ? "warn" : "success", "sm")}
                              title={x.isDefault ? "Set another currency as default first" : x.status === "Active" ? "Deactivate" : "Activate"}
                            >
                              <Power size={12} />
                              <span className="hidden sm:inline">{x.status === "Active" ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => voidCurrency(x)}
                              disabled={busy || x.isDefault}
                              className={buttonClass("danger", "sm")}
                              title={x.isDefault ? "Set another currency as default first" : "Void"}
                            >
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
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> currencies
        </p>
      )}
    </div>
  );
}

function CurrencyForm({
  item,
  isFirst,
  onCancel,
  onSaved,
}: {
  item: CurrencyItem | null;
  isFirst: boolean;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!item;
  const [form, setForm] = useState<FormState>(
    item
      ? { code: item.code, name: item.name, exchangeRate: fmtRate(item.exchangeRate), roundingMode: item.roundingMode || "EXACT", isDefault: item.isDefault }
      : { ...EMPTY, isDefault: isFirst }
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<keyof FormState>>(new Set());

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (missing.has(key)) setMissing((m) => new Set([...m].filter((k) => k !== key)));
  };
  const invalid = (key: keyof FormState) => (missing.has(key) ? "border-rose-300 bg-rose-50/40" : "");
  const err = (key: keyof FormState) => (missing.has(key) ? "Required" : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rate = Number(form.exchangeRate);
    const empty = (
      [
        ["code", "Currency Code"],
        ["name", "Currency Name"],
        ["exchangeRate", "Exchange Rate"],
      ] as [keyof FormState, string][]
    ).filter(([k]) => !String(form[k]).trim());
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setMissing(new Set(["exchangeRate"]));
      setError("Exchange rate must be a number greater than zero.");
      return;
    }

    // Code and name are immutable once saved, so only send them on create.
    const payload = isEdit
      ? { id: item!.id, exchangeRate: rate.toFixed(3), roundingMode: form.roundingMode, ...(form.isDefault && !item!.isDefault ? { isDefault: true } : {}) }
      : { code: form.code.trim().toUpperCase(), name: form.name.trim(), exchangeRate: rate.toFixed(3), roundingMode: form.roundingMode, isDefault: form.isDefault, status: "Active" };

    setSaving(true);
    try {
      const res = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save currency.");
      toast.success(isEdit ? "Currency updated." : "Currency created.");
      onSaved();
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save currency.");
      setSaving(false);
    }
  };

  const code = form.code.trim().toUpperCase();
  const title = isEdit ? `${item!.code} · ${item!.name}` : code ? `${code}${form.name.trim() ? ` · ${form.name.trim()}` : ""}` : "New Currency";
  const rateNum = Number(form.exchangeRate);
  const lockedDefault = isEdit && item!.isDefault;

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Coins size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Currency Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
                {lockedDefault && <Badge tone="amber" dot size="md">Default</Badge>}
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
              {isEdit ? "Save Changes" : "Create Currency"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Coins} tone="indigo" title="Currency" description="Code and name are locked once saved" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Currency Code" required={!isEdit} error={err("code")} help={isEdit ? undefined : "ISO code, e.g. USD. Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between font-mono`}>
                  {item!.code} <Lock size={12} className="text-slate-400" />
                </div>
              ) : (
                <input
                  value={form.code}
                  onChange={(e) => set("code", e.target.value.toUpperCase())}
                  maxLength={10}
                  autoFocus
                  placeholder="e.g. USD"
                  className={`${inputClass} font-mono uppercase ${invalid("code")}`}
                />
              )}
            </Field>
            <Field label="Currency Name" required={!isEdit} error={err("name")} help={isEdit ? undefined : "Must be unique."}>
              {isEdit ? (
                <div className={`${readOnlyClass} flex items-center justify-between`}>
                  <span className="truncate">{item!.name}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                </div>
              ) : (
                <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. US Dollar" className={`${inputClass} ${invalid("name")}`} />
              )}
            </Field>
            <Field
              label="Exchange Rate"
              required
              error={err("exchangeRate")}
              help={Number.isFinite(rateNum) && rateNum > 0 ? `1 ${code || item?.code || "unit"} = ${rateNum.toFixed(3)} INR` : "INR per 1 unit, up to 3 decimals."}
            >
              <div className="relative">
                <input
                  inputMode="decimal"
                  value={form.exchangeRate}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "" || /^[0-9]*\.?[0-9]{0,3}$/.test(v)) set("exchangeRate", v);
                  }}
                  onBlur={() => {
                    const n = Number(form.exchangeRate);
                    if (form.exchangeRate && Number.isFinite(n)) set("exchangeRate", n.toFixed(3));
                  }}
                  placeholder="e.g. 83.250"
                  className={`${inputClass} pr-12 text-right font-mono tabular-nums ${invalid("exchangeRate")}`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[11px] font-medium text-slate-400">INR</span>
              </div>
            </Field>
            <Field label="Default currency" help={lockedDefault ? "To change the default, set another currency as default." : "Pre-selected on new documents. Replaces the current default."}>
              <label className={`flex h-8 items-center gap-2 text-[13px] ${lockedDefault ? "cursor-not-allowed text-slate-500" : "cursor-pointer text-slate-700"}`}>
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  disabled={lockedDefault}
                  onChange={(e) => set("isDefault", e.target.checked)}
                  className={checkboxClass}
                />
                Make this the default currency
              </label>
            </Field>
          </div>
        </Card>

        <Card icon={Scale} tone="slate" title="Rounding" description="How document totals in this currency are rounded" className="xl:self-start">
          <Segmented
            options={ROUNDING.map((r) => ({ value: r.value, label: r.label }))}
            value={form.roundingMode}
            onChange={(v) => set("roundingMode", v)}
            variant="primary"
            fullWidth
            ariaLabel="Rounding mode"
          />
          <p className="mt-2 text-[11px] text-slate-500">{ROUNDING.find((r) => r.value === form.roundingMode)?.help}</p>
        </Card>
      </div>
    </form>
  );
}
