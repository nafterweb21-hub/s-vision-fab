"use client";
import { workOrderHref } from "@/lib/work-order-url";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Clock,
  Download,
  Hourglass,
  Loader2,
  Minus,
  Search,
  SearchX,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Badge, EmptyState, buttonClass, inputClass, labelClass, selectTriggerClass } from "@/components/form-ui";
import type { WoCostingRow } from "@/lib/wo-costing";

type Filters = {
  workOrderNo: string;
  customer: string;
  projectCode: string;
  customerRef: string;
  jobDescription: string;
  dateFrom: string;
  dateTo: string;
};

const EMPTY_FILTERS: Filters = {
  workOrderNo: "",
  customer: "",
  projectCode: "",
  customerRef: "",
  jobDescription: "",
  dateFrom: "",
  dateTo: "",
};

const FILTER_FIELDS: { key: keyof Filters; label: string; placeholder?: string; type?: string }[] = [
  { key: "workOrderNo", label: "WO No", placeholder: "Work order no" },
  { key: "customer", label: "Customer", placeholder: "Customer name" },
  { key: "projectCode", label: "Project Code", placeholder: "Project code" },
  { key: "customerRef", label: "Customer Ref No", placeholder: "Customer PO ref" },
  { key: "jobDescription", label: "Job Description", placeholder: "Job description" },
  { key: "dateFrom", label: "WO Date From", type: "date" },
  { key: "dateTo", label: "WO Date To", type: "date" },
];

type SortKey = "wo" | "margin-asc" | "profit-desc" | "loss-first" | "cost-desc";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "wo", label: "WO No" },
  { key: "loss-first", label: "Biggest loss first" },
  { key: "margin-asc", label: "Lowest margin first" },
  { key: "profit-desc", label: "Highest profit first" },
  { key: "cost-desc", label: "Highest cost first" },
];

const COST_SERIES = [
  { key: "manpowerCost", label: "Manpower", color: "#2a78d6" },
  { key: "purchasingCost", label: "Purchasing", color: "#eb6834" },
  { key: "subconCost", label: "Subcon", color: "#1baf7a" },
] as const;

const money = (v: number) =>
  new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
/** Accounting style: losses in brackets. */
const pl = (v: number) => (v < 0 ? `(${money(-v)})` : money(v));
const fmtDate = (v: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).replace(/ /g, "-");
};

function marginBand(pct: number | null) {
  if (pct === null) return { tone: "slate" as const, icon: Minus, label: "No sales" };
  if (pct < 0) return { tone: "rose" as const, icon: TrendingDown, label: "Loss" };
  if (pct < 20) return { tone: "amber" as const, icon: TrendingUp, label: "Thin" };
  return { tone: "emerald" as const, icon: TrendingUp, label: "Healthy" };
}

function summarize(rows: WoCostingRow[]) {
  const t = {
    qty: 0,
    manHours: 0,
    salesAmt: 0,
    manpowerCost: 0,
    purchasingCost: 0,
    subconCost: 0,
    totalCost: 0,
    marginAmt: 0,
    pendingPoCost: 0,
    profitable: 0,
    lossMaking: 0,
    profitSum: 0,
    lossSum: 0,
  };
  for (const r of rows) {
    t.qty += r.qty;
    t.manHours += r.manHours;
    t.salesAmt += r.salesAmt;
    t.manpowerCost += r.manpowerCost;
    t.purchasingCost += r.purchasingCost;
    t.subconCost += r.subconCost;
    t.totalCost += r.totalCost;
    t.marginAmt += r.marginAmt;
    t.pendingPoCost += r.pendingPoCost;
    if (r.marginAmt < 0) {
      t.lossMaking += 1;
      t.lossSum += r.marginAmt;
    } else {
      t.profitable += 1;
      t.profitSum += r.marginAmt;
    }
  }
  return { ...t, marginPct: t.salesAmt > 0 ? (t.marginAmt / t.salesAmt) * 100 : null };
}

type ReportResponse = { rows: WoCostingRow[]; companyName: string; localCurrency: string };

async function requestReport(f: Filters): Promise<ReportResponse> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v.trim()) params.append(k, v.trim());
  const res = await fetch(`/api/reports/work-order-costing-report?${params.toString()}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Failed to load report");
  return json;
}

export default function WorkOrderCostingReportPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [rows, setRows] = useState<WoCostingRow[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [localCurrency, setLocalCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<SortKey>("wo");

  /** Fetch with the given filters and apply the result; loading must already be set by the caller. */
  const fetchReport = useCallback(
    (f: Filters) =>
      requestReport(f)
        .then((json) => {
          setRows(json.rows);
          setCompanyName(json.companyName);
          setLocalCurrency(json.localCurrency);
          setApplied(f);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed to load report"))
        .finally(() => setLoading(false)),
    [],
  );

  const load = (f: Filters) => {
    setLoading(true);
    setError("");
    fetchReport(f);
  };

  // Initial load: all completed work orders (loading starts true).
  useEffect(() => {
    fetchReport(EMPTY_FILTERS);
  }, [fetchReport]);

  const sorted = useMemo(() => {
    const r = [...rows];
    const by: Record<SortKey, (a: WoCostingRow, b: WoCostingRow) => number> = {
      wo: (a, b) => a.workOrderNo.localeCompare(b.workOrderNo),
      "loss-first": (a, b) => a.marginAmt - b.marginAmt,
      "margin-asc": (a, b) => (a.marginPct ?? Infinity) - (b.marginPct ?? Infinity),
      "profit-desc": (a, b) => b.marginAmt - a.marginAmt,
      "cost-desc": (a, b) => b.totalCost - a.totalCost,
    };
    return r.sort(by[sort]);
  }, [rows, sort]);

  const totals = useMemo(() => summarize(rows), [rows]);
  const dirty = JSON.stringify(filters) !== JSON.stringify(applied);
  const hasFilters = Object.values(applied).some((v) => v.trim() !== "");
  const firstLoad = loading && rows.length === 0 && !error;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load(filters);
  };
  const clear = () => {
    setFilters(EMPTY_FILTERS);
    load(EMPTY_FILTERS);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <TrendingUp size={18} />
          </span>
          <div className="min-w-0">
            <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
              <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
              <span>/</span>
              <span>Production</span>
              <span>/</span>
              <span className="text-slate-500">Work Order Costing Report</span>
            </nav>
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Work Order Costing Report</h1>
            <p className="text-xs text-slate-500">
              Profit &amp; loss per completed work order. All amounts in {localCurrency}.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => exportExcel(sorted, totals, { companyName, localCurrency, filters: applied })}
          disabled={loading || rows.length === 0}
          className={buttonClass("primary", "md")}
        >
          <Download size={14} /> Export Excel
        </button>
      </div>

      {/* Search criteria */}
      <form onSubmit={onSubmit} className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FILTER_FIELDS.map((f) => (
            <div key={f.key}>
              <label htmlFor={`f-${f.key}`} className={labelClass}>{f.label}</label>
              <input
                id={`f-${f.key}`}
                type={f.type ?? "text"}
                value={filters[f.key]}
                placeholder={f.placeholder}
                onChange={(e) => setFilters((s) => ({ ...s, [f.key]: e.target.value }))}
                className={inputClass}
              />
            </div>
          ))}
          <div className="flex items-end gap-2">
            <button type="submit" disabled={loading} className={buttonClass(dirty ? "primary" : "secondary", "md", "flex-1")}>
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Search
            </button>
            {(hasFilters || dirty) && (
              <button type="button" onClick={clear} disabled={loading} className={buttonClass("ghost", "md")}>
                Clear
              </button>
            )}
          </div>
        </div>
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">
          <AlertCircle size={14} />
          <p className="font-medium">{error}</p>
        </div>
      )}

      {firstLoad ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white">
          <Loader2 size={20} className="animate-spin text-indigo-600" />
          <p className="text-xs text-slate-500">Loading report...</p>
        </div>
      ) : rows.length === 0 && !error ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          {hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No completed work orders match these filters"
              action={<button type="button" onClick={clear} className={buttonClass("secondary", "md")}>Clear filters</button>}
            />
          ) : (
            <EmptyState
              icon={TrendingUp}
              tone="indigo"
              title="No completed work orders yet"
              description="Work orders show up here once they are marked Completed."
            />
          )}
        </div>
      ) : rows.length > 0 ? (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <ProfitAndLoss totals={totals} currency={localCurrency} count={rows.length} />
            <Highlights totals={totals} currency={localCurrency} />
          </div>
          <CostingTable rows={sorted} totals={totals} sort={sort} onSort={setSort} currency={localCurrency} />
          <p className="px-1 text-[11px] text-slate-400">
            Manpower = timesheet minutes × process cost per minute. Purchasing and Subcon = Approved / Issued POs, before tax,
            converted at each PO&apos;s exchange rate. Sales converted at the sales order&apos;s exchange rate. Margin bands:
            Healthy ≥ 20% · Thin 0–20% · Loss &lt; 0%. The Excel export has every report column.
          </p>
        </div>
      ) : null}
    </div>
  );
}

type Totals = ReturnType<typeof summarize>;

function PlLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1.5 ${strong ? "font-semibold text-slate-900" : "text-slate-700"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function ProfitAndLoss({ totals, currency, count }: { totals: Totals; currency: string; count: number }) {
  const isLoss = totals.marginAmt < 0;
  const band = marginBand(totals.marginPct);
  const share = (v: number) => (totals.salesAmt > 0 ? `${((v / totals.salesAmt) * 100).toFixed(1)}%` : "–");

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">Profit &amp; Loss</h2>
        <span className="text-[11px] text-slate-500">
          {count} completed work order{count === 1 ? "" : "s"} · {currency}
        </span>
      </div>
      <div className="divide-y divide-slate-100 text-[13px]">
        <PlLine label="Sales" value={money(totals.salesAmt)} strong />
        <div className="py-1">
          <p className="pt-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">Less: cost of work orders</p>
          {COST_SERIES.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-3 py-1 text-slate-700">
              <span className="inline-flex items-center gap-2 pl-4">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden />
                {s.label} cost
              </span>
              <span className="flex items-center gap-3 tabular-nums">
                <span className="w-12 text-right text-[11px] text-slate-400">{share(totals[s.key])}</span>
                <span className="w-32 text-right">{money(totals[s.key])}</span>
              </span>
            </div>
          ))}
        </div>
        <PlLine label="Total cost" value={`(${money(totals.totalCost)})`} />
        <div className={`-mx-4 mt-1 flex items-center justify-between gap-3 px-4 py-2.5 ${isLoss ? "bg-rose-50" : "bg-emerald-50"}`}>
          <span className={`text-sm font-semibold ${isLoss ? "text-rose-800" : "text-emerald-800"}`}>
            {isLoss ? "Net Loss" : "Net Profit"}
          </span>
          <span className="flex items-center gap-2">
            <Badge tone={band.tone} icon={band.icon}>
              {totals.marginPct === null ? band.label : `${totals.marginPct.toFixed(1)}%`}
            </Badge>
            <span className={`text-base font-semibold tabular-nums ${isLoss ? "text-rose-800" : "text-emerald-800"}`}>
              {pl(totals.marginAmt)}
            </span>
          </span>
        </div>
      </div>
      {totals.totalCost > 0 && (
        <div className="mt-3">
          <CostBar parts={COST_SERIES.map((s) => ({ ...s, value: totals[s.key] }))} total={totals.totalCost} />
        </div>
      )}
    </section>
  );
}

function Highlights({ totals, currency }: { totals: Totals; currency: string }) {
  const tiles: { label: string; value: string; sub: React.ReactNode; tone?: string }[] = [
    {
      label: "Profitable WOs",
      value: String(totals.profitable),
      sub: `${money(totals.profitSum)} ${currency} profit`,
      tone: "text-emerald-700",
    },
    {
      label: "Loss-making WOs",
      value: String(totals.lossMaking),
      sub: totals.lossMaking ? `${pl(totals.lossSum)} ${currency} loss` : "None",
      tone: totals.lossMaking ? "text-rose-700" : undefined,
    },
    {
      label: "Man hours",
      value: totals.manHours.toLocaleString("en-IN", { maximumFractionDigits: 1 }),
      sub: totals.manHours > 0 ? `${money(totals.manpowerCost / totals.manHours)} ${currency} / hour` : "No timesheets",
    },
    {
      label: "POs awaiting approval",
      value: money(totals.pendingPoCost),
      sub: totals.pendingPoCost > 0 ? "Not in costs yet — margin may drop" : "Nothing pending",
      tone: totals.pendingPoCost > 0 ? "text-amber-700" : undefined,
    },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{t.label}</p>
          <p className={`mt-1 text-xl font-semibold tabular-nums tracking-tight ${t.tone ?? "text-slate-900"}`}>{t.value}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{t.sub}</p>
        </div>
      ))}
    </div>
  );
}

function CostingTable({
  rows,
  totals,
  sort,
  onSort,
  currency,
}: {
  rows: WoCostingRow[];
  totals: Totals;
  sort: SortKey;
  onSort: (s: SortKey) => void;
  currency: string;
}) {
  const th = "px-3 py-2 font-medium";
  const num = "px-3 py-2 text-right tabular-nums";
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Work orders</h2>
        <select value={sort} onChange={(e) => onSort(e.target.value as SortKey)} className={`${selectTriggerClass} w-full sm:w-52`} aria-label="Sort">
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>Sort: {s.label}</option>
          ))}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] uppercase tracking-wide text-slate-500">
              <th className={`${th} pl-4`}>Work Order</th>
              <th className={th}>Customer / Job</th>
              <th className={`${th} text-right`}>Qty</th>
              <th className={`${th} text-right`}>Man Hr</th>
              <th className={`${th} text-right`}>Sales</th>
              {COST_SERIES.map((s) => (
                <th key={s.key} className={`${th} hidden text-right lg:table-cell`}>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} aria-hidden />
                    {s.label}
                  </span>
                </th>
              ))}
              <th className={`${th} text-right`}>Total Cost</th>
              <th className={`${th} text-right`}>Profit / (Loss)</th>
              <th className={`${th} pr-4 text-right`}>Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => {
              const band = marginBand(r.marginPct);
              const loss = r.marginAmt < 0;
              return (
                <tr key={r.workOrderNo} className={`align-top transition-colors hover:bg-indigo-50/40 ${loss ? "bg-rose-50/40" : ""}`}>
                  <td className="py-2 pl-4 pr-3">
                    <Link
                      href={workOrderHref(r.workOrderNo)}
                      className="whitespace-nowrap font-mono font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                    >
                      {r.workOrderNo}
                    </Link>
                    <p className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(r.date)}</p>
                  </td>
                  <td className="max-w-[260px] px-3 py-2">
                    <p className="truncate font-medium text-slate-800" title={r.customerName}>{r.customerName}</p>
                    <p className="truncate text-[11px] text-slate-500" title={r.jobDescription}>
                      {[r.projectCode, r.jobDescription].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </td>
                  <td className={`${num} text-slate-700`}>
                    <span className="whitespace-nowrap">
                      {r.qty.toLocaleString("en-IN")} <span className="text-[11px] text-slate-400">{r.uom}</span>
                    </span>
                  </td>
                  <td className={`${num} text-slate-700`}>{r.manHours.toFixed(1)}</td>
                  <td className={`${num} text-slate-900`}>
                    <span className="whitespace-nowrap">{money(r.salesAmt)}</span>
                    {r.currency && r.currency.toUpperCase() !== currency.toUpperCase() && (
                      <p className="whitespace-nowrap text-[11px] text-slate-400" title={`Rate ${r.exchangeRate}`}>
                        {r.currency} {money(r.amount)}
                      </p>
                    )}
                  </td>
                  {COST_SERIES.map((s) => (
                    <td key={s.key} className={`${num} hidden lg:table-cell ${r[s.key] ? "text-slate-600" : "text-slate-300"}`}>
                      {money(r[s.key])}
                    </td>
                  ))}
                  <td className={`${num} font-semibold text-slate-900`}>
                    <span className="whitespace-nowrap">{money(r.totalCost)}</span>
                    {r.pendingPoCost > 0 && (
                      <p className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-normal text-amber-700" title="Draft or pending-approval POs, not counted yet">
                        <Hourglass size={10} /> +{money(r.pendingPoCost)}
                      </p>
                    )}
                  </td>
                  <td className={`${num} whitespace-nowrap font-semibold ${loss ? "text-rose-700" : "text-emerald-700"}`}>
                    {pl(r.marginAmt)}
                  </td>
                  <td className="py-2 pl-3 pr-4 text-right">
                    <Badge tone={band.tone} icon={band.icon}>
                      {r.marginPct === null ? band.label : `${r.marginPct.toFixed(1)}%`}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50/70 font-semibold">
            <tr>
              <td colSpan={2} className="py-2 pl-4 pr-3 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Total · {rows.length} WO{rows.length === 1 ? "" : "s"}
              </td>
              <td className={num} />
              <td className={`${num} text-slate-700`}>
                <span className="inline-flex items-center gap-1"><Clock size={11} className="text-slate-400" />{totals.manHours.toFixed(1)}</span>
              </td>
              <td className={`${num} text-slate-900`}>{money(totals.salesAmt)}</td>
              {COST_SERIES.map((s) => (
                <td key={s.key} className={`${num} hidden text-slate-700 lg:table-cell`}>{money(totals[s.key])}</td>
              ))}
              <td className={`${num} text-slate-900`}>{money(totals.totalCost)}</td>
              <td className={`${num} whitespace-nowrap ${totals.marginAmt < 0 ? "text-rose-700" : "text-emerald-700"}`}>{pl(totals.marginAmt)}</td>
              <td className="py-2 pl-3 pr-4 text-right">
                {totals.marginPct === null ? "–" : `${totals.marginPct.toFixed(1)}%`}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function CostBar({ parts, total }: { parts: { key: string; label: string; color: string; value: number }[]; total: number }) {
  const visible = parts.filter((p) => p.value > 0);
  return (
    <div
      className="flex h-1.5 w-full gap-[2px] overflow-hidden rounded-full bg-slate-100"
      role="img"
      aria-label={visible.map((p) => `${p.label} ${money(p.value)}`).join(", ")}
    >
      {visible.map((p) => (
        <span
          key={p.key}
          className="h-full first:rounded-l-full last:rounded-r-full"
          style={{ width: `${(p.value / total) * 100}%`, background: p.color }}
          title={`${p.label}: ${money(p.value)} (${((p.value / total) * 100).toFixed(0)}%)`}
        />
      ))}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Excel export: sheet 1 = full spec columns + totals; sheet 2 = P&L statement.
// ──────────────────────────────────────────────────────────────────────────────

const MONEY_FMT = "#,##0.00;(#,##0.00)";
const PCT_FMT = '0.0"%";(0.0"%")';

function exportExcel(
  rows: WoCostingRow[],
  totals: Totals,
  ctx: { companyName: string; localCurrency: string; filters: Filters },
) {
  const now = new Date();
  const generated = `Generated on ${fmtDate(now.toISOString())} ${now.toLocaleTimeString("en-GB")}`;
  const lc = ctx.localCurrency;
  const filterText = FILTER_FIELDS.filter((f) => ctx.filters[f.key].trim())
    .map((f) => `${f.label}: ${ctx.filters[f.key]}`)
    .join(" | ");

  const headers = [
    "Customer", "Project Code", "Customer Ref", "Currency", "Exchange Rate", "Job Description", "UOM", "Unit Price",
    "WO No", "WO Date", "Internal Quo No", "Delivery Date", "Qty", "Amount", "Man Hour",
    `Sales Amt (${lc})`, `Manpower Cost (${lc})`, `Purchasing Cost (${lc})`, `Subcon Cost (${lc})`, `Total Cost (${lc})`,
    `Margin Amt (${lc})`, "Margin %", "Profit / Loss", `POs Awaiting Approval (${lc})`,
  ];
  // Column indexes by format.
  const moneyCols = [7, 13, 15, 16, 17, 18, 19, 20, 23];
  const pctCols = [21];
  const decCols = [4, 14];

  const head: (string | number)[][] = [
    ["Work Order Costing Report"],
    [ctx.companyName],
    [generated],
    [filterText ? `Filters: ${filterText} | Completed WOs only` : "Completed WOs only"],
    [],
    headers,
  ];
  const body = rows.map((r) => [
    r.customerName, r.projectCode, r.customerRef, r.currency, r.exchangeRate, r.jobDescription, r.uom, r.unitPrice,
    r.workOrderNo, fmtDate(r.date), r.internalQuotationNo, fmtDate(r.deliveryDate), r.qty, r.amount, round(r.manHours, 2),
    round(r.salesAmt), round(r.manpowerCost), round(r.purchasingCost), round(r.subconCost), round(r.totalCost),
    round(r.marginAmt), r.marginPct === null ? "" : round(r.marginPct, 1), r.marginAmt < 0 ? "Loss" : "Profit",
    round(r.pendingPoCost),
  ]);
  const totalRow = [
    `TOTAL (${rows.length} WOs)`, "", "", "", "", "", "", "", "", "", "", "", round(totals.qty, 2), "", round(totals.manHours, 2),
    round(totals.salesAmt), round(totals.manpowerCost), round(totals.purchasingCost), round(totals.subconCost),
    round(totals.totalCost), round(totals.marginAmt), totals.marginPct === null ? "" : round(totals.marginPct, 1),
    totals.marginAmt < 0 ? "Loss" : "Profit", round(totals.pendingPoCost),
  ];

  const ws = XLSX.utils.aoa_to_sheet([...head, ...body, [], totalRow]);
  const firstData = head.length; // 0-based row index of first data row
  const lastRow = firstData + body.length + 1;
  for (let r = firstData; r <= lastRow; r++) {
    for (const c of moneyCols) setFmt(ws, r, c, MONEY_FMT);
    for (const c of pctCols) setFmt(ws, r, c, PCT_FMT);
    for (const c of decCols) setFmt(ws, r, c, "#,##0.00##");
  }
  ws["!cols"] = headers.map((h, i) => ({ wch: i === 0 || i === 5 ? 30 : Math.max(12, h.length + 2) }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: head.length - 1, c: 0 }, e: { r: firstData + body.length - 1, c: headers.length - 1 } }) };

  // P&L statement
  const pct = (v: number) => (totals.salesAmt > 0 ? round((v / totals.salesAmt) * 100, 1) : "");
  const plRows: (string | number)[][] = [
    ["Profit & Loss — Completed Work Orders"],
    [ctx.companyName],
    [generated],
    [filterText ? `Filters: ${filterText}` : ""],
    [],
    ["", `Amount (${lc})`, "% of Sales"],
    ["Sales", round(totals.salesAmt), totals.salesAmt > 0 ? 100 : ""],
    ["Less: Manpower cost", round(totals.manpowerCost), pct(totals.manpowerCost)],
    ["Less: Purchasing cost", round(totals.purchasingCost), pct(totals.purchasingCost)],
    ["Less: Subcon cost", round(totals.subconCost), pct(totals.subconCost)],
    ["Total cost", round(totals.totalCost), pct(totals.totalCost)],
    [],
    [totals.marginAmt < 0 ? "NET LOSS" : "NET PROFIT", round(totals.marginAmt), pct(totals.marginAmt)],
    [],
    ["Work orders", rows.length],
    ["Profitable work orders", totals.profitable],
    ["Loss-making work orders", totals.lossMaking],
    ["Total profit from profitable WOs", round(totals.profitSum)],
    ["Total loss from loss-making WOs", round(totals.lossSum)],
    ["Man hours", round(totals.manHours, 2)],
    ["POs awaiting approval (not in costs)", round(totals.pendingPoCost)],
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(plRows);
  for (let r = 6; r < plRows.length; r++) {
    setFmt(ws2, r, 1, MONEY_FMT);
    setFmt(ws2, r, 2, PCT_FMT);
  }
  for (const r of [14, 15, 16]) setFmt(ws2, r, 1, "0");
  setFmt(ws2, 19, 1, "#,##0.00");
  ws2["!cols"] = [{ wch: 40 }, { wch: 20 }, { wch: 12 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "WO Costing");
  XLSX.utils.book_append_sheet(wb, ws2, "Profit & Loss");
  XLSX.writeFile(wb, `WO_Costing_Report_${now.toISOString().slice(0, 10)}.xlsx`);
}

function round(v: number, dp = 2) {
  const f = 10 ** dp;
  return Math.round((v || 0) * f) / f;
}

function setFmt(ws: XLSX.WorkSheet, r: number, c: number, z: string) {
  const cell = ws[XLSX.utils.encode_cell({ r, c })];
  if (cell && cell.t === "n") cell.z = z;
}
