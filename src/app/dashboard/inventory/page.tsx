"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Armchair,
  ArrowLeftRight,
  Box,
  ChevronDown,
  ClipboardList,
  Droplet,
  Edit2,
  Layers,
  PackageOpen,
  Plus,
  RefreshCw,
  SearchX,
  Trash2,
} from "lucide-react";
import { canCreate, canEdit, canDelete } from "@/lib/access";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";
import { deleteMaterialProfile } from "@/app/dashboard/master-profile/material/actions";
import { Badge, EmptyState, Segmented, TONES, buttonClass, type Tone } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, fmtDate } from "@/components/purchasing/DocListParts";
import MovementModal from "./movement-modal";

type InventorySummary = {
  id: string;
  partNo: string;
  description: string;
  shape: string;
  size: string;
  category: string;
  materialStatus: string;
  internalUom: string;
  openingStock: number;
  onOrderQty: number;
  receivedQty: number;
  returnedQty: number;
  consumedQty: number;
  reservedQty: number;
  openPoCount: number;
  netReceivedQty: number;
  balance: number;
  available: number;
  /** Purchase UOM pieces are counted in; empty when the material has no piece count. */
  pieceUom: string;
  openingPieces: number;
  onOrderPcs: number;
  netReceivedPcs: number;
  consumedPcs: number;
  balancePcs: number;
};

type WorkOrderSummary = {
  workOrderNo: string;
  customer: string;
  salesOrderNo: string;
  date: string | null;
  items: Array<{
    id: string;
    partNo: string;
    description: string;
    prNo: string;
    poNo: string;
    supplier: string;
    prQty: number;
    poQty: number;
    receivedQty: number;
    outstandingQty: number;
    unitPriceSgd: number;
    totalCostSgd: number;
  }>;
};

type Tab = "summary" | "by-work-order";
type StockFilter = "All" | "Short" | "Reserved" | "OnOrder" | "Inactive";

const STOCK_FILTERS: { key: StockFilter; label: string; tone: Tone; hint: string; match: (r: InventorySummary) => boolean }[] = [
  { key: "All", label: "All materials", tone: "indigo", hint: "", match: () => true },
  { key: "Short", label: "Short (available < 0)", tone: "rose", hint: "Reserved or consumed beyond what is on hand", match: (r) => r.available < 0 },
  { key: "Reserved", label: "Reserved", tone: "amber", hint: "Requisitioned but not yet issued", match: (r) => r.reservedQty > 0 },
  { key: "OnOrder", label: "On order", tone: "sky", hint: "Open purchase orders not yet received", match: (r) => r.onOrderQty > 0 || r.openPoCount > 0 },
  { key: "Inactive", label: "Inactive", tone: "slate", hint: "Material profile is not Active", match: (r) => r.materialStatus !== "Active" },
];

async function loadJson<T>(url: string, failMsg: string): Promise<{ data: T | null; error: string }> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(failMsg);
    return { data: (await res.json()) as T, error: "" };
  } catch (err: unknown) {
    return { data: null, error: err instanceof Error ? err.message : failMsg };
  }
}

const qty = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InventoryPage() {
  const { data: session } = useSession();
  const [tab, setTab] = useState<Tab>("summary");
  const [search, setSearch] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("All");

  // Each tab is loaded once (search filters client-side) and on Refresh.
  const [summaryRows, setSummaryRows] = useState<InventorySummary[] | null>(null);
  const [summaryError, setSummaryError] = useState("");
  const [woRows, setWoRows] = useState<WorkOrderSummary[] | null>(null);
  const [woError, setWoError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [movement, setMovement] = useState<{ id: string; desc: string } | null>(null);

  const fetchSummary = useCallback(
    () =>
      loadJson<InventorySummary[]>("/api/inventory/summary", "Failed to load inventory summary").then(({ data, error }) => {
        if (data) setSummaryRows(data);
        else setSummaryRows((prev) => prev ?? []);
        setSummaryError(error);
      }),
    [],
  );

  const fetchByWorkOrder = useCallback(
    () =>
      loadJson<WorkOrderSummary[]>("/api/inventory/by-work-order", "Failed to load work order inventory").then(({ data, error }) => {
        if (data) setWoRows(data);
        else setWoRows((prev) => prev ?? []);
        setWoError(error);
      }),
    [],
  );

  useEffect(() => {
    if (tab === "summary" && summaryRows === null) void fetchSummary();
    if (tab === "by-work-order" && woRows === null) void fetchByWorkOrder();
  }, [tab, summaryRows, woRows, fetchSummary, fetchByWorkOrder]);

  async function refresh() {
    setRefreshing(true);
    await (tab === "summary" ? fetchSummary() : fetchByWorkOrder());
    setRefreshing(false);
  }

  // Summary rows are Material Profiles, so editing and deleting them is governed
  // by that module, not by Inventory.
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const allowEdit = canEdit(permissions, "MATERIAL_PROFILE", role);
  const allowDelete = canDelete(permissions, "MATERIAL_PROFILE", role);

  async function handleDeleteMaterial(row: InventorySummary) {
    const label = row.partNo || row.description;
    if (!(await customConfirm(`Delete material "${label}"? This action cannot be undone.`))) return;

    const res = await deleteMaterialProfile(row.id);
    if (res.success) {
      hotToast.success("Material deleted");
      fetchSummary();
    } else {
      hotToast.error(res.error || "Failed to delete material");
    }
  }

  const q = search.trim().toLowerCase();

  const searchedSummary = useMemo(() => {
    const rows = summaryRows ?? [];
    if (!q) return rows;
    return rows.filter((r) => [r.partNo, r.description, r.category].some((v) => v?.toLowerCase().includes(q)));
  }, [summaryRows, q]);

  const counts = useMemo(() => {
    const c = {} as Record<StockFilter, number>;
    for (const f of STOCK_FILTERS) c[f.key] = searchedSummary.filter(f.match).length;
    return c;
  }, [searchedSummary]);

  const visibleSummary = useMemo(() => {
    const f = STOCK_FILTERS.find((x) => x.key === stockFilter)!;
    return searchedSummary.filter(f.match);
  }, [searchedSummary, stockFilter]);

  const visibleWo = useMemo(() => {
    const rows = woRows ?? [];
    if (!q) return rows;
    return rows.filter(
      (wo) =>
        wo.workOrderNo.toLowerCase().includes(q) ||
        wo.customer.toLowerCase().includes(q) ||
        wo.items.some((i) => [i.partNo, i.poNo, i.prNo, i.supplier].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [woRows, q]);

  const hasFilters = q !== "" || (tab === "summary" && stockFilter !== "All");
  const clearFilters = () => {
    setSearch("");
    setStockFilter("All");
  };

  const loading = tab === "summary" ? summaryRows === null : woRows === null;
  const error = tab === "summary" ? summaryError : woError;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Box size={18} />
          </span>
          <div className="min-w-0">
            <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
              <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
              <span>/</span>
              <span className="text-slate-500">Inventory</span>
            </nav>
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Inventory</h1>
            <p className="text-xs text-slate-500">Stock levels derived from POs, goods receipts, returns and consumption.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={refresh} disabled={refreshing || loading} className={buttonClass("secondary", "md")}>
            <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
          <AddItemMenu />
        </div>
      </div>

      <Segmented<Tab>
        ariaLabel="Inventory view"
        size="md"
        value={tab}
        onChange={setTab}
        options={[
          { value: "summary", label: "Inventory Summary", icon: Layers },
          { value: "by-work-order", label: "By Work Order", icon: ClipboardList },
        ]}
      />

      {tab === "summary" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" role="tablist" aria-label="Filter by stock state">
          {STOCK_FILTERS.map((f) => {
            const active = stockFilter === f.key;
            const n = summaryRows === null ? null : counts[f.key];
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStockFilter(f.key)}
                title={f.hint || undefined}
                className={`relative flex min-w-0 flex-col items-start overflow-hidden rounded-lg border px-3 py-2 pl-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 ${
                  active ? "border-indigo-300 bg-indigo-50/60 shadow-sm ring-1 ring-indigo-500/15" : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span className={`absolute inset-y-0 left-0 w-[3px] ${TONES[f.tone].bar}`} />
                <span className={`flex w-full items-center gap-1.5 truncate text-[11px] font-medium ${active ? "text-indigo-700" : "text-slate-500"}`}>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONES[f.tone].dot}`} />
                  <span className="truncate">{f.label}</span>
                </span>
                <span className={`text-base font-semibold leading-tight tabular-nums ${active ? "text-indigo-900" : "text-slate-900"} ${n === 0 ? "opacity-40" : ""}`}>
                  {n === null ? "–" : n}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={tab === "summary" ? "Search part no, description or category..." : "Search WO no, customer, part, PO or supplier..."}
          refreshing={refreshing}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {error && <ErrorBlock message={error} />}

        {loading ? (
          <LoadingBlock label={tab === "summary" ? "Loading inventory..." : "Loading work order inventory..."} />
        ) : tab === "summary" ? (
          <SummaryTable
            rows={visibleSummary}
            hasFilters={hasFilters}
            onClear={clearFilters}
            onOpenMovement={(id, desc) => setMovement({ id, desc })}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            onDelete={handleDeleteMaterial}
          />
        ) : (
          <WorkOrderList rows={visibleWo} hasFilters={hasFilters} onClear={clearFilters} />
        )}
      </div>

      {!loading && (tab === "summary" ? visibleSummary.length > 0 : visibleWo.length > 0) && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing{" "}
          <span className="font-medium tabular-nums text-slate-600">{tab === "summary" ? visibleSummary.length : visibleWo.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{tab === "summary" ? summaryRows?.length ?? 0 : woRows?.length ?? 0}</span>{" "}
          {tab === "summary" ? "materials" : "work orders"}
        </p>
      )}

      {movement && <MovementModal materialId={movement.id} description={movement.desc} onClose={() => setMovement(null)} />}
    </div>
  );
}

/**
 * Inventory Summary is derived from documents, so there is nothing to create
 * here. This is pure navigation into the Item Master pages, and it only offers
 * the ones the role may actually create in.
 */
function AddItemMenu() {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const role = session?.user?.role;
  const permissions = session?.user?.permissions;

  const targets = [
    { code: "RAW_MATERIAL", href: "/dashboard/inventory/raw-materials", label: "Raw Material", icon: Layers, iconClass: "text-amber-600" },
    { code: "CONSUMABLE", href: "/dashboard/inventory/consumables", label: "Consumable", icon: Droplet, iconClass: "text-cyan-600" },
    { code: "FIXED_ASSET", href: "/dashboard/inventory/fixed-assets", label: "Fixed Asset", icon: Armchair, iconClass: "text-purple-600" },
  ].filter((t) => canCreate(permissions, t.code, role));

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  if (targets.length === 0) return null;

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        id="btn-add-inventory"
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={buttonClass("primary", "md")}
      >
        <Plus size={14} /> Add
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1.5 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          {targets.map(({ href, label, icon: Icon, iconClass }) => (
            <Link
              key={href}
              href={href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-[13px] text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Icon size={14} className={iconClass} />
              {label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function NoResults({ hasFilters, onClear, emptyTitle, emptyDescription }: { hasFilters: boolean; onClear: () => void; emptyTitle: string; emptyDescription: string }) {
  return hasFilters ? (
    <EmptyState
      icon={SearchX}
      tone="slate"
      title="Nothing matches these filters"
      action={
        <button type="button" onClick={onClear} className={buttonClass("secondary", "md")}>
          Clear filters
        </button>
      }
    />
  ) : (
    <EmptyState icon={PackageOpen} tone="indigo" title={emptyTitle} description={emptyDescription} />
  );
}

function Qty({ value, uom, className = "text-slate-700" }: { value: number; uom: string; className?: string }) {
  return (
    <span className={`tabular-nums ${className}`}>
      {qty(value)}
      {uom && <span className="ml-1 text-[10px] font-normal uppercase text-slate-400">{uom}</span>}
    </span>
  );
}

const pcs = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

/**
 * Pieces first, weight underneath. A material never bought by the piece has no
 * piece count, so it shows the weight alone.
 */
function DualQty({
  pieces,
  pieceUom,
  value,
  uom,
  className = "text-slate-700",
}: {
  pieces: number;
  pieceUom: string;
  value: number;
  uom: string;
  className?: string;
}) {
  if (!pieceUom) return <Qty value={value} uom={uom} className={className} />;
  return (
    <span className="inline-flex flex-col items-end leading-tight">
      <span className={`tabular-nums ${className}`}>
        {pcs(pieces)}
        <span className="ml-1 text-[10px] font-normal uppercase text-slate-400">{pieceUom}</span>
      </span>
      <span className="text-[11px] font-normal tabular-nums text-slate-400">
        {qty(value)}
        {uom && <span className="ml-1 text-[10px] uppercase">{uom}</span>}
      </span>
    </span>
  );
}

function SummaryTable({
  rows,
  hasFilters,
  onClear,
  onOpenMovement,
  allowEdit,
  allowDelete,
  onDelete,
}: {
  rows: InventorySummary[];
  hasFilters: boolean;
  onClear: () => void;
  onOpenMovement: (id: string, desc: string) => void;
  allowEdit: boolean;
  allowDelete: boolean;
  onDelete: (row: InventorySummary) => void;
}) {
  if (rows.length === 0) {
    return (
      <NoResults
        hasFilters={hasFilters}
        onClear={onClear}
        emptyTitle="No inventory records yet"
        emptyDescription="Materials appear here once a Material Profile exists. Balances build up from POs, goods receipts and consumption."
      />
    );
  }

  const th = "whitespace-nowrap px-3 py-2 font-medium";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            <th className="w-10 py-2 pl-4 pr-2 font-medium">#</th>
            <th className={th}>Material</th>
            <th className={`${th} hidden lg:table-cell`}>Status</th>
            <th className={`${th} hidden text-right 2xl:table-cell`} title="Stock held before any document was raised">Opening</th>
            <th className={`${th} hidden text-right md:table-cell`}>On Order</th>
            <th className={`${th} hidden text-right md:table-cell`}>Net Received</th>
            <th className={`${th} hidden text-right 2xl:table-cell`}>Consumed</th>
            <th className={`${th} hidden text-right sm:table-cell`} title="Requisitioned but not yet issued">Reserved</th>
            <th className={`${th} text-right`} title="On hand: opening stock plus net received, less consumed">Balance</th>
            <th className={`${th} text-right`} title="Balance less reserved">Available</th>
            <th className="px-4 py-2 text-right font-medium">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => {
            const short = r.available < 0;
            return (
              <tr
                key={r.id}
                className={`group align-top transition-colors hover:bg-indigo-50/40 ${short ? "bg-rose-50/40 shadow-[inset_3px_0_0_0_rgb(244_63_94)]" : ""}`}
              >
                <td className="py-2 pl-4 pr-2 text-xs tabular-nums text-slate-400">{i + 1}</td>
                <td className="px-3 py-2">
                  <div className="min-w-0 max-w-[260px]">
                    <p className="truncate font-mono text-[13px] font-semibold text-slate-900" title={r.partNo}>{r.partNo || "—"}</p>
                    <p className="truncate text-[11px] text-slate-500" title={r.description}>
                      {r.description || "—"}
                      {r.category && <span className="text-slate-400"> · {r.category}</span>}
                    </p>
                  </div>
                </td>
                <td className="hidden px-3 py-2 lg:table-cell">
                  <Badge tone={r.materialStatus === "Active" ? "emerald" : "slate"} dot>
                    {r.materialStatus || "—"}
                  </Badge>
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right 2xl:table-cell">
                  <DualQty pieces={r.openingPieces} pieceUom={r.pieceUom} value={r.openingStock} uom={r.internalUom} />
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right md:table-cell">
                  <DualQty pieces={r.onOrderPcs} pieceUom={r.pieceUom} value={r.onOrderQty} uom={r.internalUom} className={r.onOrderQty > 0 || r.onOrderPcs > 0 ? "text-sky-700" : "text-slate-400"} />
                  {r.openPoCount > 0 && (
                    <p className="text-[11px] text-amber-700">
                      {r.openPoCount} open PO{r.openPoCount === 1 ? "" : "s"}
                    </p>
                  )}
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right md:table-cell">
                  <DualQty pieces={r.netReceivedPcs} pieceUom={r.pieceUom} value={r.netReceivedQty} uom={r.internalUom} className={r.netReceivedQty > 0 || r.netReceivedPcs > 0 ? "text-emerald-700" : "text-slate-400"} />
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right 2xl:table-cell">
                  <DualQty pieces={r.consumedPcs} pieceUom={r.pieceUom} value={r.consumedQty} uom={r.internalUom} className={r.consumedQty > 0 || r.consumedPcs > 0 ? "text-slate-700" : "text-slate-400"} />
                </td>
                <td className="hidden whitespace-nowrap px-3 py-2 text-right sm:table-cell">
                  <Qty value={r.reservedQty} uom={r.internalUom} className={r.reservedQty > 0 ? "text-amber-700" : "text-slate-400"} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <DualQty pieces={r.balancePcs} pieceUom={r.pieceUom} value={r.balance} uom={r.internalUom} className={`font-semibold ${r.balance < 0 || r.balancePcs < 0 ? "text-rose-600" : "text-slate-900"}`} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right">
                  <Qty value={r.available} uom={r.internalUom} className={`font-medium ${short ? "text-rose-600" : "text-slate-700"}`} />
                </td>
                <td className="px-4 py-2">
                  <div className="flex items-center justify-end gap-1 lg:opacity-75 lg:group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => onOpenMovement(r.id, r.partNo ? `${r.partNo} — ${r.description}` : r.description)}
                      className={buttonClass("secondary", "sm")}
                      title="Movement history"
                    >
                      <ArrowLeftRight size={12} /> Movements
                    </button>
                    {/* Rows are Material Profiles — edit them where they live. */}
                    {allowEdit && (
                      <Link
                        href={`/dashboard/master-profile/material/${r.id}/edit`}
                        className={buttonClass("ghost", "sm", "w-7 px-0")}
                        title="Edit material profile"
                        aria-label="Edit material profile"
                      >
                        <Edit2 size={13} />
                      </Link>
                    )}
                    {allowDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(r)}
                        className={buttonClass("ghost", "sm", "w-7 px-0 hover:bg-rose-50 hover:text-rose-600")}
                        title="Delete material profile"
                        aria-label="Delete material profile"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function WorkOrderList({ rows, hasFilters, onClear }: { rows: WorkOrderSummary[]; hasFilters: boolean; onClear: () => void }) {
  if (rows.length === 0) {
    return (
      <NoResults
        hasFilters={hasFilters}
        onClear={onClear}
        emptyTitle="No work order purchases yet"
        emptyDescription="Work orders appear here once a purchase order is raised against them."
      />
    );
  }

  return (
    <div className="divide-y divide-slate-200">
      {rows.map((wo) => {
        const poQty = wo.items.reduce((s, i) => s + i.poQty, 0);
        const received = wo.items.reduce((s, i) => s + Math.min(i.receivedQty, i.poQty), 0);
        const pct = poQty > 0 ? Math.min(100, (received / poQty) * 100) : 0;
        const cost = wo.items.reduce((s, i) => s + i.totalCostSgd, 0);
        const outstandingLines = wo.items.filter((i) => i.outstandingQty > 0).length;
        return (
          <section key={wo.workOrderNo}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-slate-50/70 px-4 py-2.5">
              <div className="min-w-0">
                <Link
                  href={`/dashboard/production/work-order/${encodeURIComponent(wo.workOrderNo)}`}
                  className="font-mono text-[13px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  {wo.workOrderNo}
                </Link>
                <p className="truncate text-[11px] text-slate-500">
                  {wo.customer || "—"} · {fmtDate(wo.date)}
                </p>
              </div>
              <div className="w-40">
                <div className="flex items-baseline justify-between text-[11px] text-slate-500">
                  <span>Received</span>
                  <span className="tabular-nums">{Math.round(pct)}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                  <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
              <div className="ml-auto flex items-center gap-2">
                {outstandingLines > 0 ? (
                  <Badge tone="amber" dot>
                    {outstandingLines} line{outstandingLines === 1 ? "" : "s"} outstanding
                  </Badge>
                ) : (
                  <Badge tone="emerald" dot>Fully received</Badge>
                )}
                <span className="text-xs text-slate-500">
                  Cost <span className="font-semibold tabular-nums text-slate-800">{money(cost)}</span>
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    <th className="py-1.5 pl-4 pr-3 font-medium">Part</th>
                    <th className="hidden px-3 py-1.5 font-medium md:table-cell">PR No</th>
                    <th className="px-3 py-1.5 font-medium">PO No</th>
                    <th className="hidden px-3 py-1.5 font-medium lg:table-cell">Supplier</th>
                    <th className="px-3 py-1.5 text-right font-medium">PO Qty</th>
                    <th className="px-3 py-1.5 text-right font-medium">Received</th>
                    <th className="px-3 py-1.5 text-right font-medium">Outstanding</th>
                    <th className="hidden px-4 py-1.5 text-right font-medium sm:table-cell">Cost (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wo.items.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-indigo-50/40">
                      <td className="py-1.5 pl-4 pr-3">
                        <div className="max-w-[240px]">
                          {item.partNo ? (
                            <>
                              <p className="truncate font-mono text-xs font-semibold text-slate-800">{item.partNo}</p>
                              {item.description && <p className="truncate text-[11px] text-slate-500" title={item.description}>{item.description}</p>}
                            </>
                          ) : (
                            <p className="truncate text-xs font-medium text-slate-800" title={item.description}>{item.description || "—"}</p>
                          )}
                        </div>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-1.5 font-mono text-xs text-slate-600 md:table-cell">{item.prNo || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 font-mono text-xs font-medium text-slate-800">{item.poNo || "—"}</td>
                      <td className="hidden max-w-[180px] truncate px-3 py-1.5 text-slate-600 lg:table-cell" title={item.supplier}>{item.supplier || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-700">{qty(item.poQty)}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-emerald-700">{qty(item.receivedQty)}</td>
                      <td className={`whitespace-nowrap px-3 py-1.5 text-right tabular-nums ${item.outstandingQty > 0 ? "font-medium text-amber-700" : "text-slate-400"}`}>
                        {qty(item.outstandingQty)}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-1.5 text-right tabular-nums text-slate-700 sm:table-cell">{money(item.totalCostSgd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
