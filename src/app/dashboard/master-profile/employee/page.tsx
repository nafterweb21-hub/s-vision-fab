"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Eye, EyeOff, Mail, Pencil, Plus, Power, SearchX, Smartphone, Users } from "lucide-react";
import { Badge, EmptyState, InitialsAvatar, StatusBadge, buttonClass, selectTriggerClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { customConfirm } from "@/lib/customConfirm";
import { RecordStatus } from "@/lib/status";
import { EMPLOYEE_BASE, EMPLOYMENT_TYPE_OPTIONS, EmployeeBreadcrumb, type EmployeeRecord } from "./components/employee-shared";

const TABS = ["All", "Active", "Inactive"] as const;
type Tab = (typeof TABS)[number];

function maskAadhar(v: string) {
  if (!v) return "—";
  return v.length <= 4 ? "••••" : `••••-••••-${v.slice(-4)}`;
}

const fmtDate = (v: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
};

export default function EmployeeProfilePage() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [employment, setEmployment] = useState("All");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/employees");
      if (!res.ok) throw new Error("Failed to load employees.");
      setEmployees(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load employees.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const active = employees.filter((e) => e.status === RecordStatus.Active).length;
    return { All: employees.length, Active: active, Inactive: employees.length - active } as Record<Tab, number>;
  }, [employees]);

  const q = search.trim().toLowerCase();
  const visible = employees.filter((e) => {
    if (tab === "Active" && e.status !== RecordStatus.Active) return false;
    if (tab === "Inactive" && e.status === RecordStatus.Active) return false;
    if (employment !== "All" && e.employmentType !== employment) return false;
    if (!q) return true;
    return [e.code, e.name, e.email, e.designation, e.aadharNumber, e.mobileNo].some((v) => (v || "").toLowerCase().includes(q));
  });
  const hasFilters = q !== "" || tab !== "All" || employment !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
    setEmployment("All");
  };

  const toggleStatus = async (emp: EmployeeRecord) => {
    const next = emp.status === RecordStatus.Active ? RecordStatus.Inactive : RecordStatus.Active;
    if (
      next === RecordStatus.Inactive &&
      !(await customConfirm(`Deactivate ${emp.name}? They will no longer be available for selection on new records.`))
    )
      return;
    setBusyId(emp.id);
    try {
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update status.");
      setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, status: next } : e)));
      toast.success(`${emp.name} is now ${next}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleReveal = (id: string) =>
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const addButton = (
    <Link href={`${EMPLOYEE_BASE}/new`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Employee
    </Link>
  );
  const firstLoad = loading && employees.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Users size={18} />
          </span>
          <div className="min-w-0">
            <EmployeeBreadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Employee Profile</h1>
            <p className="text-xs text-slate-500">Operators, inspectors and staff. An employee doesn&apos;t need a system login.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All employees" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search by code, name, designation, Aadhar, email or mobile..."
              refreshing={loading && employees.length > 0}
              hasFilters={hasFilters}
              onClear={clearFilters}
            />
          </div>
          <div className="border-b border-slate-100 px-4 pb-2.5 sm:py-2.5 sm:pl-0">
            <select
              value={employment}
              onChange={(e) => setEmployment(e.target.value)}
              aria-label="Employment type"
              className={`${selectTriggerClass} w-full sm:w-48`}
            >
              <option value="All">All employment types</option>
              {EMPLOYMENT_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {firstLoad ? (
          <LoadingBlock label="Loading employees..." />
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
              title="No employees match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Users} title="No employees yet." description="Add the people who run, inspect and approve work." action={addButton} />
          )
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Code</th>
                  <th className="px-3 py-2 font-medium">Employee</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Aadhar No</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Contact</th>
                  <th className="hidden px-3 py-2 font-medium xl:table-cell">Employment</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((e) => {
                  const inactive = e.status !== RecordStatus.Active;
                  const shown = revealed.has(e.id);
                  const joined = fmtDate(e.doj);
                  return (
                    <tr key={e.id} className="group transition-colors hover:bg-indigo-50/40">
                      <td className="py-2 pl-4 pr-3">
                        <StatusBadge status={e.status} />
                      </td>
                      <td className="px-3 py-2">
                        <Link href={`${EMPLOYEE_BASE}/${e.id}/edit`} className="font-mono text-[13px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline">
                          {e.code}
                        </Link>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex min-w-0 max-w-[260px] items-center gap-2" title={e.name}>
                          <InitialsAvatar name={e.name} />
                          <div className="min-w-0">
                            <p className={`truncate font-medium ${inactive ? "text-slate-500" : "text-slate-800"}`}>{e.name}</p>
                            <p className="truncate text-[11px] text-slate-400">{e.designation || "No designation"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-3 py-2 lg:table-cell">
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-600">
                          {shown ? e.aadharNumber || "—" : maskAadhar(e.aadharNumber)}
                          {e.aadharNumber && (
                            <button
                              type="button"
                              onClick={() => toggleReveal(e.id)}
                              aria-label={shown ? "Hide Aadhar number" : "Show Aadhar number"}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                              {shown ? <EyeOff size={12} /> : <Eye size={12} />}
                            </button>
                          )}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2 text-xs md:table-cell">
                        <a href={`mailto:${e.email}`} className="flex max-w-[220px] items-center gap-1 truncate text-slate-700 hover:text-indigo-600">
                          <Mail size={11} className="shrink-0 text-slate-400" />
                          <span className="truncate">{e.email}</span>
                        </a>
                        <p className="mt-0.5 flex items-center gap-1 text-slate-400">
                          <Smartphone size={11} className="shrink-0" />
                          {e.mobileNo || "—"}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2 xl:table-cell">
                        {e.employmentType ? <Badge tone="slate">{e.employmentType}</Badge> : <span className="text-slate-300">—</span>}
                        {joined && <p className="mt-0.5 text-[11px] text-slate-400">Joined {joined}</p>}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5 lg:opacity-75 lg:group-hover:opacity-100">
                          <Link href={`${EMPLOYEE_BASE}/${e.id}/edit`} className={buttonClass("secondary", "sm")}>
                            <Pencil size={12} /> Edit
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleStatus(e)}
                            disabled={busyId === e.id}
                            className={buttonClass(inactive ? "success" : "warn", "sm")}
                            title={inactive ? "Activate" : "Deactivate"}
                          >
                            <Power size={12} />
                            <span className="hidden sm:inline">{inactive ? "Activate" : "Deactivate"}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!error && employees.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{employees.length}</span> employees
        </p>
      )}
    </div>
  );
}
