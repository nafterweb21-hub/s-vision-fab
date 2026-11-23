"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { Ban, Check, PackageCheck, Pencil, Plus, Printer, RefreshCw, SearchX } from "lucide-react";
import { canCreate, canEdit, canExport } from "@/lib/access";
import { customConfirm } from "@/lib/customConfirm";
import { EmptyState, StatusBadge, TONES, buttonClass, type Tone } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, fmtDate } from "@/components/purchasing/DocListParts";

const MODULE = "JOB_WORK_RETURN";
const API = "/api/inventory/job-work-return";
const FORM = "/dashboard/inventory/job-work-return";
const PRINT = "/print/job-work-return";

type Status = "Draft" | "Submitted" | "Void";

type JobWorkReturn = {
  id: string;
  jwrNo: string;
  date: string;
  customerName: string;
  deliveryOrderNo: string | null;
  vehicleNo: string | null;
  issuedByName: string;
  remark: string | null;
  status: Status;
  totalQty: number;
  items: { id: string; jwiNo: string; partNo: string | null; description: string; uomName: string }[];
};

const STATUS_TONE: Record<Status, Tone> = { Draft: "slate", Submitted: "emerald", Void: "rose" };

const TILES: { key: "All" | Status; label: string; tone: Tone; hint: string }[] = [
  { key: "All", label: "All returns", tone: "indigo", hint: "" },
  { key: "Draft", label: "Draft", tone: "slate", hint: "Saved but not returned; pending balance unchanged" },
  { key: "Submitted", label: "Submitted", tone: "emerald", hint: "Returned; customer's pending balance reduced" },
  { key: "Void", label: "Void", tone: "rose", hint: "Voided; quantity back in pending balance" },
];

const qtyFmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });

async function loadRows(): Promise<{ data: JobWorkReturn[] | null; error: string }> {
  try {
    const res = await fetch(API);
    const body = await res.json().catch(() => null);
    if (!res.ok) return { data: null, error: body?.error || "Failed to load job work returns" };
    return { data: body as JobWorkReturn[], error: "" };
  } catch (e: unknown) {
    return { data: null, error: e instanceof Error ? e.message : "Failed to load job work returns" };
  }
}

export default function JobWorkReturnPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const allowCreate = canCreate(permissions, MODULE, role);
  const allowEdit = canEdit(permissions, MODULE, role);
  const allowPrint = canExport(permissions, MODULE, role);

  const [rows, setRows] = useState<JobWorkReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tile, setTile] = useState<(typeof TILES)[number]["key"]>("All");

  const apply = useCallback((r: { data: JobWorkReturn[] | null; error: string }) => {
    if (r.data) setRows(r.data);
    setError(r.error);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadRows().then(apply);
  }, [apply]);

  const refresh = () => {
    setRefreshing(true);
    loadRows().then(apply);
  };

  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [
        r.jwrNo,
        r.customerName,
        r.deliveryOrderNo ?? "",
        r.vehicleNo ?? "",
        r.issuedByName,
        r.remark ?? "",
        ...r.items.map((i) => `${i.jwiNo} ${i.partNo ?? ""} ${i.description}`),
      ].some((v) => v.toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: searched.length };
    for (const r of searched) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [searched]);

  const visible = tile === "All" ? searched : searched.filter((r) => r.status === tile);
  const hasFilters = search.trim() !== "" || tile !== "All";
  const clearFilters = () => {
    setSearch("");
    setTile("All");
  };

  async function transition(row: JobWorkReturn, action: "submit" | "void") {
    const verb = action === "submit" ? "Submit" : "Void";
    const warning =
      action === "submit"
        ? `Submit ${row.jwrNo}? This returns the material and reduces the customer's pending balance.`
        : `Void ${row.jwrNo}? This puts the quantity back into pending balance. This cannot be undone.`;
    if (!(await customConfirm(warning))) return;

    const res = await fetch(`${API}/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(body.error || `Failed to ${verb.toLowerCase()}`);

    toast.success(`${row.jwrNo} ${action === "submit" ? "submitted" : "voided"}`);
    refresh();
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm shadow-sky-500/20 sm:inline-flex">
            <PackageCheck size={18} />
          </span>
          <div className="min-w-0">
            <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
              <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
              <span>/</span>
              <Link href="/dashboard/inventory" className="hover:text-slate-600">Inventory</Link>
              <span>/</span>
              <span className="text-slate-500">Job Work Return</span>
            </nav>
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Job Work Return</h1>
            <p className="text-xs text-slate-500">Return customer material received for job work. Submitting reduces the customer&apos;s pending balance.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={refresh} disabled={refreshing || loading} className={buttonClass("secondary", "md")}>
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
          {allowCreate && (
            <Link href={`${FORM}/new`} className={buttonClass("primary", "md")}>
              <Plus size={14} /> New Return
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Filter by status">
        {TILES.map((t) => {
          const active = tile === t.key;
          const n = counts[t.key] ?? 0;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTile(t.key)}
              title={t.hint || undefined}
              className={`relative flex min-w-0 flex-col items-start overflow-hidden rounded-lg border px-3 py-2 pl-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                active ? "border-indigo-300 bg-indigo-50/60 shadow-sm ring-1 ring-indigo-500/15" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className={`absolute inset-y-0 left-0 w-[3px] ${TONES[t.tone].bar}`} />
              <span className={`flex w-full items-center gap-1.5 truncate text-[11px] font-medium ${active ? "text-indigo-700" : "text-slate-500"}`}>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONES[t.tone].dot}`} />
                <span className="truncate">{t.label}</span>
              </span>
              <span className={`text-base font-semibold leading-tight tabular-nums ${active ? "text-indigo-900" : "text-slate-900"} ${n === 0 ? "opacity-40" : ""}`}>
                {loading ? "—" : n}
              </span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by JWR No, customer, DO No, vehicle, JWI No, part or remark..."
          refreshing={refreshing}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {loading ? (
          <LoadingBlock label="Loading job work returns..." />
        ) : error ? (
          <ErrorBlock message={error} />
        ) : visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No returns match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={PackageCheck}
              tone="sky"
              title="No job work returned yet"
              description="Create a return to send customer material back against its job work inward."
              action={
                allowCreate ? (
                  <Link href={`${FORM}/new`} className={buttonClass("primary", "md")}>
                    <Plus size={14} /> New Return
                  </Link>
                ) : undefined
              }
            />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">JWR No</th>
                  <th className="px-3 py-2 font-medium">Customer</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Items</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">DO No / Vehicle</th>
                  <th className="px-3 py-2 text-right font-medium">Total Qty</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const isVoid = r.status === "Void";
                  const isDraft = r.status === "Draft";
                  const first = r.items[0];
                  const itemLabel = (i: JobWorkReturn["items"][number]) => (i.partNo ? `${i.partNo} — ${i.description}` : i.description);
                  return (
                    <tr key={r.id} className={`group align-top transition-colors hover:bg-indigo-50/40 ${isVoid ? "text-slate-400" : ""}`}>
                      <td className="py-2 pl-4 pr-3">
                        {!isVoid ? (
                          <Link href={`${FORM}/${r.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline">
                            {r.jwrNo}
                          </Link>
                        ) : (
                          <span className="whitespace-nowrap font-mono text-[13px] font-semibold text-slate-400 line-through">{r.jwrNo}</span>
                        )}
                        <p className="text-[11px] text-slate-400">{fmtDate(r.date)}</p>
                      </td>
                      <td className="px-3 py-2">
                        <p className="max-w-[220px] truncate text-slate-700" title={r.customerName}>{r.customerName || "—"}</p>
                        {r.issuedByName && <p className="max-w-[220px] truncate text-[11px] text-slate-400">By {r.issuedByName}</p>}
                      </td>
                      <td className="hidden max-w-[260px] px-3 py-2 lg:table-cell">
                        {first ? (
                          <>
                            <p className="truncate text-slate-700" title={r.items.map(itemLabel).join(", ")}>
                              {itemLabel(first)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {r.items.length} item{r.items.length === 1 ? "" : "s"}
                              {r.items.length > 1 && <> · +{r.items.length - 1} more</>}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="hidden px-3 py-2 md:table-cell">
                        <p className="whitespace-nowrap font-mono text-xs text-slate-700">{r.deliveryOrderNo || "—"}</p>
                        <p className="text-[11px] text-slate-400">{r.vehicleNo || "—"}</p>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums font-medium ${isVoid ? "text-slate-400 line-through" : "text-slate-900"}`}>
                        {qtyFmt(r.totalQty)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} tone={STATUS_TONE[r.status] ?? "slate"} />
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center justify-end gap-1">
                          {allowEdit && isDraft && (
                            <button
                              type="button"
                              onClick={() => transition(r, "submit")}
                              title="Submit — returns material and reduces pending balance"
                              className={buttonClass("secondary", "sm", "text-emerald-700")}
                            >
                              <Check size={12} /> Submit
                            </button>
                          )}
                          {allowEdit && isDraft && (
                            <Link
                              href={`${FORM}/${r.id}`}
                              title="Edit draft"
                              aria-label={`Edit ${r.jwrNo}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            >
                              <Pencil size={14} />
                            </Link>
                          )}
                          {allowPrint && !isDraft && (
                            <a
                              href={`${PRINT}/${r.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Print return challan"
                              aria-label={`Print ${r.jwrNo}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            >
                              <Printer size={14} />
                            </a>
                          )}
                          {allowEdit && r.status === "Submitted" && (
                            <button
                              type="button"
                              onClick={() => transition(r, "void")}
                              title="Void — puts the quantity back into pending balance"
                              aria-label={`Void ${r.jwrNo}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Ban size={14} />
                            </button>
                          )}
                          {!((allowEdit && !isVoid) || (allowPrint && !isDraft)) && <span className="text-xs text-slate-300">—</span>}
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

      {!loading && visible.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> returns
        </p>
      )}
    </div>
  );
}
