"use client";
import { workOrderHref } from "@/lib/work-order-url";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { Ban, Check, PackageMinus, Pencil, Plus, RefreshCw, SearchX } from "lucide-react";
import { canCreate, canEdit } from "@/lib/access";
import { customConfirm } from "@/lib/customConfirm";
import { EmptyState, InitialsAvatar, StatusBadge, TONES, buttonClass, type Tone } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, fmtDate } from "@/components/purchasing/DocListParts";

const MODULE = "MATERIAL_CONSUMPTION";
const API = "/api/inventory/consumption";
const FORM = "/dashboard/inventory/consumption";

type Status = "Draft" | "Submitted" | "Void";

type Consumption = {
  id: string;
  mcNo: string;
  date: string;
  workOrderNo: string;
  customerName: string;
  issuedByName: string;
  remark: string | null;
  status: Status;
  totalAmount: number;
  items: { id: string; code: string; name: string }[];
};

const STATUS_TONE: Record<Status, Tone> = { Draft: "slate", Submitted: "emerald", Void: "rose" };

const TILES: { key: "All" | Status; label: string; tone: Tone; hint: string }[] = [
  { key: "All", label: "All issues", tone: "indigo", hint: "" },
  { key: "Draft", label: "Draft", tone: "slate", hint: "Saved but not issued; stock not yet reduced" },
  { key: "Submitted", label: "Submitted", tone: "emerald", hint: "Issued; stock on hand reduced" },
  { key: "Void", label: "Void", tone: "rose", hint: "Voided; material returned to stock" },
];

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function loadRows(): Promise<{ data: Consumption[] | null; error: string }> {
  try {
    const res = await fetch(API);
    const body = await res.json().catch(() => null);
    if (!res.ok) return { data: null, error: body?.error || "Failed to load consumptions" };
    return { data: body as Consumption[], error: "" };
  } catch (e: unknown) {
    return { data: null, error: e instanceof Error ? e.message : "Failed to load consumptions" };
  }
}

export default function MaterialConsumptionPage() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const allowCreate = canCreate(permissions, MODULE, role);
  const allowEdit = canEdit(permissions, MODULE, role);

  const [rows, setRows] = useState<Consumption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [tile, setTile] = useState<(typeof TILES)[number]["key"]>("All");

  const apply = useCallback((r: { data: Consumption[] | null; error: string }) => {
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
      [r.mcNo, r.workOrderNo, r.customerName, r.issuedByName, r.remark ?? ""].some((v) => v.toLowerCase().includes(q)),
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

  async function transition(row: Consumption, action: "submit" | "void") {
    const verb = action === "submit" ? "Submit" : "Void";
    const warning =
      action === "submit"
        ? `Submit ${row.mcNo}? This will issue the material and reduce stock on hand.`
        : `Void ${row.mcNo}? The issued material will be returned to stock. This cannot be undone.`;
    if (!(await customConfirm(warning))) return;

    const res = await fetch(`${API}/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return toast.error(body.error || `Failed to ${verb.toLowerCase()}`);

    toast.success(`${row.mcNo} ${action === "submit" ? "submitted" : "voided"}`);
    refresh();
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-indigo-600 text-white shadow-sm shadow-rose-500/20 sm:inline-flex">
            <PackageMinus size={18} />
          </span>
          <div className="min-w-0">
            <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
              <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
              <span>/</span>
              <Link href="/dashboard/inventory" className="hover:text-slate-600">Inventory</Link>
              <span>/</span>
              <span className="text-slate-500">Material Consumption</span>
            </nav>
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Material Consumption</h1>
            <p className="text-xs text-slate-500">Issue raw materials and consumables to a work order. Submitting reduces stock on hand.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={refresh} disabled={refreshing || loading} className={buttonClass("secondary", "md")}>
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
          {allowCreate && (
            <Link href={`${FORM}/new`} className={buttonClass("primary", "md")}>
              <Plus size={14} /> New Consumption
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
          placeholder="Search by MC No, work order, customer, issuer or remark..."
          refreshing={refreshing}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {loading ? (
          <LoadingBlock label="Loading consumptions..." />
        ) : error ? (
          <ErrorBlock message={error} />
        ) : visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No consumptions match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={PackageMinus}
              tone="rose"
              title="No material issued yet"
              description="Create a consumption to issue raw materials or consumables against a work order."
              action={
                allowCreate ? (
                  <Link href={`${FORM}/new`} className={buttonClass("primary", "md")}>
                    <Plus size={14} /> New Consumption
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
                  <th className="py-2 pl-4 pr-3 font-medium">MC No</th>
                  <th className="px-3 py-2 font-medium">Work Order</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Items</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Issued By</th>
                  <th className="px-3 py-2 text-right font-medium">Total Cost (INR)</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const isVoid = r.status === "Void";
                  const first = r.items[0];
                  return (
                    <tr key={r.id} className={`group align-top transition-colors hover:bg-indigo-50/40 ${isVoid ? "text-slate-400" : ""}`}>
                      <td className="py-2 pl-4 pr-3">
                        {allowEdit && !isVoid ? (
                          <Link href={`${FORM}/${r.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline">
                            {r.mcNo}
                          </Link>
                        ) : (
                          <span className={`whitespace-nowrap font-mono text-[13px] font-semibold ${isVoid ? "text-slate-400 line-through" : "text-slate-800"}`}>{r.mcNo}</span>
                        )}
                        <p className="text-[11px] text-slate-400">{fmtDate(r.date)}</p>
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={workOrderHref(r.workOrderNo)}
                          className="whitespace-nowrap font-mono text-xs font-medium text-slate-700 hover:text-indigo-700 hover:underline"
                        >
                          {r.workOrderNo}
                        </Link>
                        <p className="max-w-[200px] truncate text-[11px] text-slate-500" title={r.customerName}>{r.customerName || "—"}</p>
                      </td>
                      <td className="hidden max-w-[260px] px-3 py-2 lg:table-cell">
                        {first ? (
                          <>
                            <p className="truncate text-slate-700" title={r.items.map((i) => i.name || i.code).join(", ")}>
                              {first.name || first.code}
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
                        <div className="flex min-w-0 max-w-[180px] items-center gap-2" title={r.issuedByName}>
                          <InitialsAvatar name={r.issuedByName || "?"} />
                          <span className="truncate text-slate-700">{r.issuedByName || "—"}</span>
                        </div>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2 text-right tabular-nums font-medium ${isVoid ? "text-slate-400 line-through" : "text-slate-900"}`}>
                        {money(r.totalAmount)}
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} tone={STATUS_TONE[r.status] ?? "slate"} />
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center justify-end gap-1">
                          {allowEdit && r.status === "Draft" && (
                            <button
                              type="button"
                              onClick={() => transition(r, "submit")}
                              title="Submit — issues material and reduces stock"
                              className={buttonClass("secondary", "sm", "text-emerald-700")}
                            >
                              <Check size={12} /> Submit
                            </button>
                          )}
                          {allowEdit && !isVoid && (
                            <Link
                              href={`${FORM}/${r.id}`}
                              title={r.status === "Draft" ? "Edit draft" : "Edit — saving adjusts stock on hand"}
                              aria-label={`Edit ${r.mcNo}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-indigo-600"
                            >
                              <Pencil size={14} />
                            </Link>
                          )}
                          {allowEdit && r.status === "Submitted" && (
                            <button
                              type="button"
                              onClick={() => transition(r, "void")}
                              title="Void — returns material to stock"
                              aria-label={`Void ${r.mcNo}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Ban size={14} />
                            </button>
                          )}
                          {(!allowEdit || isVoid) && <span className="text-xs text-slate-300">—</span>}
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
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> consumptions
        </p>
      )}
    </div>
  );
}
