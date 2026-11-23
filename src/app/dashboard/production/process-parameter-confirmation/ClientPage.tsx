"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CheckCheck, ChevronDown, ClipboardCheck, Cog, Flame, Loader2, SearchX, SlidersHorizontal, SprayCan, type LucideIcon } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Badge, EmptyState, InitialsAvatar, TONES, buttonClass, checkboxClass, labelSmClass, selectTriggerClass, type Tone } from "@/components/form-ui";
import { SearchBar } from "@/components/purchasing/DocListParts";
import { confirmParameters } from "./actions";
import type { ParamField, ParamRow, ParamType } from "./rows";

type Option = { id: string; name?: string; serialNo?: string };

const TYPES: { key: ParamType; label: string; icon: LucideIcon; tone: Tone; hint: string }[] = [
  { key: "Welding", label: "Welding", icon: Flame, tone: "amber", hint: "Voltage, current, joint & heating" },
  { key: "SprayPainting", label: "Spray Painting", icon: SprayCan, tone: "sky", hint: "Surface prep, primer & top coat" },
  { key: "Machining", label: "Machining", icon: Cog, tone: "violet", hint: "Machine, CNC program & tool list" },
];

const fmtDateTime = (v: string | null) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const fmtDate = (v: string | null) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

const fmtTime = (v: string | null) => {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
};

function duration(a: string | null, b: string | null): string | null {
  if (!a || !b) return null;
  const mins = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  if (!Number.isFinite(mins) || mins < 0) return null;
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}

const fieldValue = (f: ParamField) => (f.fmt === "dt" ? fmtDateTime(f.value) : f.fmt === "d" ? fmtDate(f.value) : f.value ?? "—");

export default function ClientPage({
  parameters,
  options,
  currentEmployeeId,
}: {
  parameters: Record<ParamType, ParamRow[]>;
  options: { employees: Option[]; elcometers: Option[] };
  currentEmployeeId: string | null;
}) {
  const [activeTab, setActiveTab] = useState<ParamType>("Welding");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirmBy, setConfirmBy] = useState<string>(currentEmployeeId || "");
  const [elcometerId, setElcometerId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const rows = parameters[activeTab];
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => [r.workOrderNo, r.customerName, r.jobDescription, r.operator, r.customerPoRef ?? ""].some((v) => v.toLowerCase().includes(q)));
  }, [rows, search]);

  // Selection only counts rows still in the current tab (records vanish after confirm / refresh).
  const selected = selectedIds.filter((id) => rows.some((r) => r.id === id));
  const visibleIds = visible.map((r) => r.id);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.includes(id));
  const someVisibleSelected = visibleIds.some((id) => selected.includes(id));

  const switchTab = (t: ParamType) => {
    setActiveTab(t);
    setSelectedIds([]);
    setExpanded(null);
  };
  const toggleAll = () =>
    setSelectedIds(allVisibleSelected ? selected.filter((id) => !visibleIds.includes(id)) : Array.from(new Set([...selected, ...visibleIds])));
  const toggleRow = (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const isSpray = activeTab === "SprayPainting";
  const hasFilters = search.trim() !== "";
  const activeType = TYPES.find((t) => t.key === activeTab)!;

  const handleConfirm = async () => {
    if (selected.length === 0) return toast.error("Select at least one record to confirm.");
    if (!confirmBy) return toast.error("Select who is confirming.");
    if (isSpray && !elcometerId) return toast.error("Select the Elcometer Serial No used.");

    setIsSubmitting(true);
    const res = await confirmParameters(activeTab, selected, confirmBy, isSpray ? elcometerId : undefined);
    setIsSubmitting(false);
    if (res.success) {
      toast.success(`${res.count} record${res.count === 1 ? "" : "s"} confirmed.`);
      setSelectedIds([]);
      setExpanded(null);
    } else {
      toast.error(res.error);
    }
  };

  return (
    <div className="space-y-4 pb-2">
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
          <SlidersHorizontal size={18} />
        </span>
        <div className="min-w-0">
          <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
            <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
            <span>/</span>
            <span>Production</span>
            <span>/</span>
            <span className="text-slate-500">Process Parameter Confirmation</span>
          </nav>
          <h1 className="text-lg font-semibold leading-tight text-slate-900">Process Parameter Confirmation</h1>
          <p className="text-xs text-slate-500">
            Supervisor sign-off on parameters captured at Production Terminal scan-out. Values are read-only; edit them on the Work Order.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Parameter type">
        {TYPES.map((t) => {
          const active = activeTab === t.key;
          const n = parameters[t.key].length;
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(t.key)}
              title={t.hint}
              className={`relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-lg border px-3 py-2 pl-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                active ? "border-indigo-300 bg-indigo-50/60 shadow-sm ring-1 ring-indigo-500/15" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className={`absolute inset-y-0 left-0 w-[3px] ${TONES[t.tone].bar}`} />
              <span className={`hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset sm:inline-flex ${TONES[t.tone].tile}`}>
                <Icon size={15} />
              </span>
              <span className="min-w-0">
                <span className={`block truncate text-[11px] font-medium ${active ? "text-indigo-700" : "text-slate-500"}`}>{t.label}</span>
                <span className={`block text-base font-semibold leading-tight tabular-nums ${active ? "text-indigo-900" : "text-slate-900"} ${n === 0 ? "opacity-40" : ""}`}>
                  {n}
                  <span className="ml-1 text-[11px] font-normal text-slate-400">pending</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by WO No, Customer, Job or Operator..."
          refreshing={false}
          hasFilters={hasFilters}
          onClear={() => setSearch("")}
        />

        {visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No records match this search"
              action={
                <button type="button" onClick={() => setSearch("")} className={buttonClass("secondary", "md")}>
                  Clear search
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={ClipboardCheck}
              tone="emerald"
              title={`No ${activeType.label.toLowerCase()} parameters waiting`}
              description="Records appear here when an operator scans out of a routing step that captures process parameters."
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="w-10 py-2 pl-4 pr-1">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allVisibleSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = !allVisibleSelected && someVisibleSelected;
                      }}
                      onChange={toggleAll}
                      className={checkboxClass}
                    />
                  </th>
                  <th className="px-3 py-2 font-medium">WO No</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Customer / Job</th>
                  <th className="px-3 py-2 font-medium">Operator</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Time</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Qty</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Key parameters</th>
                  <th className="w-24 px-4 py-2 text-right font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const isSel = selected.includes(r.id);
                  const isOpen = expanded === r.id;
                  const dur = duration(r.timeIn, r.timeOut);
                  return (
                    <React.Fragment key={r.id}>
                      <tr
                        className={`group align-top transition-colors ${isSel ? "bg-indigo-50/50 shadow-[inset_3px_0_0_0_rgb(99_102_241)]" : "hover:bg-slate-50/70"}`}
                      >
                        <td className="py-2.5 pl-4 pr-1">
                          <input type="checkbox" aria-label={`Select ${r.workOrderNo}`} checked={isSel} onChange={() => toggleRow(r.id)} className={checkboxClass} />
                        </td>
                        <td className="px-3 py-2">
                          <span className="whitespace-nowrap font-mono text-[13px] font-semibold text-slate-900">{r.workOrderNo}</span>
                          {r.customerPoRef && <p className="text-[11px] text-slate-400">PO {r.customerPoRef}</p>}
                        </td>
                        <td className="hidden max-w-[260px] px-3 py-2 md:table-cell">
                          <p className="truncate font-medium text-slate-800" title={r.customerName}>{r.customerName}</p>
                          <p className="truncate text-[11px] text-slate-500" title={r.jobDescription}>{r.jobDescription}</p>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex min-w-0 max-w-[180px] items-center gap-2" title={r.operator}>
                            <InitialsAvatar name={r.operator} />
                            <span className="truncate text-slate-700">{r.operator}</span>
                          </div>
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-xs sm:table-cell">
                          <p className="text-slate-700">
                            {fmtTime(r.timeIn)} <span className="text-slate-300">→</span> {fmtTime(r.timeOut)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {fmtDate(r.timeIn)}
                            {dur && <> · {dur}</>}
                          </p>
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-right text-xs sm:table-cell">
                          <span className="font-semibold tabular-nums text-slate-800">{r.completedQty ?? "—"}</span>
                          <span className="tabular-nums text-slate-400"> / {r.woQty ?? "—"}</span>
                          {r.uom && <p className="text-[10px] uppercase text-slate-400">{r.uom}</p>}
                        </td>
                        <td className="hidden px-3 py-2 lg:table-cell">
                          {r.summary.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <div className="flex max-w-[340px] flex-wrap gap-1">
                              {r.summary.map((s) => (
                                <span key={s.label} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700">
                                  <span className="text-slate-400">{s.label}</span>
                                  <span className="font-medium">{s.value}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setExpanded(isOpen ? null : r.id)}
                            aria-expanded={isOpen}
                            className={buttonClass(isOpen ? "link" : "secondary", "sm")}
                          >
                            {isOpen ? "Hide" : "View"}
                            <ChevronDown size={12} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50/60">
                          <td colSpan={8} className="px-4 pb-4 pt-2">
                            <ParamDetails row={r} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 && (
          <div className="sticky bottom-0 z-10 flex flex-col gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-end">
            <div className="flex items-center gap-2 sm:self-center">
              <Badge tone={selected.length ? "indigo" : "slate"} size="md">
                {selected.length} selected
              </Badge>
              <span className="hidden text-[11px] text-slate-400 md:inline">of {rows.length} {activeType.label.toLowerCase()}</span>
            </div>
            <div className="grid flex-1 grid-cols-1 gap-2 sm:ml-auto sm:max-w-xl sm:grid-cols-2">
              <div className={isSpray ? "" : "sm:col-start-2"}>
                <label className={labelSmClass}>
                  Confirm By<span className="ml-0.5 text-rose-500">*</span>
                </label>
                <SearchableSelect value={confirmBy} onChange={(e) => setConfirmBy(e.target.value)} className={`${selectTriggerClass} w-full`} dropdownPosition="top">
                  <option value="">Select employee…</option>
                  {options.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </SearchableSelect>
              </div>
              {isSpray && (
                <div className="sm:col-start-1 sm:row-start-1">
                  <label className={labelSmClass}>
                    Elcometer Serial No<span className="ml-0.5 text-rose-500">*</span>
                  </label>
                  <SearchableSelect value={elcometerId} onChange={(e) => setElcometerId(e.target.value)} className={`${selectTriggerClass} w-full`} dropdownPosition="top">
                    <option value="">Select elcometer…</option>
                    {options.elcometers.map((elc) => (
                      <option key={elc.id} value={elc.id}>
                        {elc.serialNo}
                      </option>
                    ))}
                  </SearchableSelect>
                </div>
              )}
            </div>
            <button type="button" onClick={handleConfirm} disabled={isSubmitting || selected.length === 0} className={buttonClass("primary", "md", "sm:min-w-[120px]")}>
              {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />}
              Confirm{selected.length > 0 ? ` (${selected.length})` : ""}
            </button>
          </div>
        )}
      </div>

      {visible.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> pending {activeType.label.toLowerCase()} records
        </p>
      )}
    </div>
  );
}

function ParamDetails({ row }: { row: ParamRow }) {
  const general: ParamField[] = [
    { label: "Customer", value: row.customerName },
    { label: "Customer PO Ref", value: row.customerPoRef },
    { label: "Job Description", value: row.jobDescription, wide: true },
    { label: "Completed / WO Qty", value: `${row.completedQty ?? "—"} / ${row.woQty ?? "—"} ${row.uom}`.trim() },
    { label: "Employee", value: row.operator },
    { label: "Time IN", value: row.timeIn, fmt: "dt" },
    { label: "Time OUT", value: row.timeOut, fmt: "dt" },
  ];
  const sections = [{ title: "Work order & timesheet", fields: general }, ...row.sections];

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {sections.map((s) => (
        <section key={s.title} className="rounded-lg border border-slate-200 bg-white">
          <h3 className="border-b border-slate-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{s.title}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 p-3 sm:grid-cols-3">
            {s.fields.map((f, i) => (
              <div key={`${f.label}-${i}`} className={`min-w-0 ${f.wide ? "col-span-2 sm:col-span-3" : ""}`}>
                <dt className="truncate text-[11px] text-slate-400">{f.label}</dt>
                <dd className={`break-words text-[13px] ${f.value ? "text-slate-800" : "text-slate-300"}`}>{fieldValue(f)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}

      {row.toolList && (
        <section className="rounded-lg border border-slate-200 bg-white">
          <h3 className="flex items-center justify-between border-b border-slate-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Tool list
            <span className="font-normal normal-case tracking-normal text-slate-400">{row.toolList.length} tools</span>
          </h3>
          {row.toolList.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-400">No tools recorded.</p>
          ) : (
            <ol className="flex flex-wrap gap-1.5 p-3">
              {row.toolList.map((t, i) => (
                <li key={i} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[12px]">
                  <span className="tabular-nums text-slate-400">{i + 1}</span>
                  <span className="font-medium tabular-nums text-slate-800">{t}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
