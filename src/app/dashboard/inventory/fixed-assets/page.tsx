"use client";
import { SearchableSelect } from "@/components/SearchableSelect";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import { useEffect, useState, useMemo } from "react";
import {
  AlertCircle,
  Armchair,
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  Loader2,
  MapPin,
  Plus,
  Power,
  Receipt,
  Search,
  SearchX,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  Card,
  EmptyState,
  Field,
  Segmented,
  StatusBadge,
  TONES,
  buttonClass,
  inputClass,
  selectTriggerClass,
  type Tone,
} from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";

// ─── Types ────────────────────────────────────────────────────────────────────

type AssetStatus = "Active" | "Under Maintenance" | "Disposed" | "Inactive";

interface FixedAssetItem {
  id: string;
  assetCode: string;
  assetName: string;
  assetCategory: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number;
  departmentId: string | null;
  departmentName: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  location: string | null;
  status: AssetStatus;
  createdAt: string;
  updatedAt: string;
}

interface LookupOption {
  id: string;
  label: string;
}

interface Lookups {
  departments: LookupOption[];
  employees: LookupOption[];
}

type SortKey =
  | "assetCode_asc"
  | "assetCode_desc"
  | "createdAt_desc"
  | "createdAt_asc"
  | "purchaseDate_desc";
type StatusFilter = "All" | AssetStatus;
type ViewMode = "list" | "add" | "edit" | "view";

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

/** Assets are retired rather than deactivated, so the vocabulary is richer than Active/Inactive. */
const ASSET_STATUSES: AssetStatus[] = ["Active", "Under Maintenance", "Disposed", "Inactive"];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "createdAt_desc",    label: "Newest First" },
  { value: "createdAt_asc",     label: "Oldest First" },
  { value: "assetCode_asc",     label: "Code A → Z" },
  { value: "assetCode_desc",    label: "Code Z → A" },
  { value: "purchaseDate_desc", label: "Recently Purchased" },
];

const EMPTY_LOOKUPS: Lookups = { departments: [], employees: [] };

const STATUS_TONE: Record<AssetStatus, Tone> = {
  "Active":            "emerald",
  "Under Maintenance": "amber",
  "Disposed":          "rose",
  "Inactive":          "slate",
};

const statusLabel = (s: AssetStatus) => (s === "Inactive" ? "Deactive" : s);

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** `<input type="date">` wants YYYY-MM-DD, not a full ISO timestamp. */
function toDateInput(iso: string | null) {
  return iso ? iso.slice(0, 10) : "";
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function FixedAssetsPage() {
  // ── Data state ──
  const [items, setItems]       = useState<FixedAssetItem[]>([]);
  const [lookups, setLookups]   = useState<Lookups>(EMPTY_LOOKUPS);
  const [loading, setLoading]   = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // ── View mode ──
  const [viewMode, setViewMode]     = useState<ViewMode>("list");
  const [activeItem, setActiveItem] = useState<FixedAssetItem | null>(null);

  // ── List controls ──
  const [search, setSearch]                 = useState("");
  const [statusFilter, setStatusFilter]     = useState<StatusFilter>("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortKey, setSortKey]               = useState<SortKey>("createdAt_desc");
  const [page, setPage]                     = useState(1);

  // ── Form state ──
  const [formCode, setFormCode]                 = useState("");
  const [formName, setFormName]                 = useState("");
  const [formCategory, setFormCategory]         = useState("");
  const [formBrand, setFormBrand]               = useState("");
  const [formModel, setFormModel]               = useState("");
  const [formSerialNumber, setFormSerialNumber] = useState("");
  const [formPurchaseDate, setFormPurchaseDate] = useState("");
  const [formPurchaseCost, setFormPurchaseCost] = useState("0");
  const [formDepartmentId, setFormDepartmentId] = useState("");
  const [formAssignedToId, setFormAssignedToId] = useState("");
  const [formLocation, setFormLocation]         = useState("");
  const [formStatus, setFormStatus]             = useState<AssetStatus>("Active");
  const [submitting, setSubmitting]             = useState(false);
  const [formError, setFormError]               = useState("");

  // ─────────────────────────────────────────────────────────────────────────────
  // Fetch
  // ─────────────────────────────────────────────────────────────────────────────

  const fetchItems = async () => {
    try {
      const res = await fetch("/api/inventory/fixed-assets");
      if (!res.ok) throw new Error("Failed to load fixed asset records");
      const data: FixedAssetItem[] = await res.json();
      setItems(data);
      setErrorMsg("");
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : "Failed to load fixed asset records");
    } finally {
      setLoading(false);
    }
  };

  const fetchLookups = async () => {
    try {
      const res = await fetch("/api/inventory/lookups");
      if (!res.ok) throw new Error("Failed to load dropdown options");
      setLookups(await res.json());
    } catch (e: unknown) {
      hotToast.error(e instanceof Error ? e.message : "Failed to load dropdown options");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchItems();
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLookups();
  }, []);

  // ─────────────────────────────────────────────────────────────────────────────
  // Client-side filter / sort / paginate
  // ─────────────────────────────────────────────────────────────────────────────

  /** Asset Category is free text, so the filter offers whatever has been entered. */
  const categoryOptions = useMemo(
    () => Array.from(new Set(items.map((i) => i.assetCategory).filter(Boolean))).sort(),
    [items]
  );

  /** Search and category narrow the list; the status tiles count within that. */
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (categoryFilter === "All" || i.assetCategory === categoryFilter) &&
        (!q ||
          [i.assetCode, i.assetName, i.assetCategory, i.brand, i.model, i.serialNumber, i.location, i.departmentName, i.assignedToName].some((v) =>
            v?.toLowerCase().includes(q)
          ))
    );
  }, [items, search, categoryFilter]);

  const statusCounts = useMemo(() => {
    const c: Record<StatusFilter, number> = { All: searched.length, Active: 0, "Under Maintenance": 0, Disposed: 0, Inactive: 0 };
    for (const i of searched) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [searched]);

  const filtered = useMemo(() => {
    let list = [...searched];
    if (statusFilter !== "All") list = list.filter((i) => i.status === statusFilter);
    list.sort((a, b) => {
      switch (sortKey) {
        case "assetCode_asc":     return a.assetCode.localeCompare(b.assetCode);
        case "assetCode_desc":    return b.assetCode.localeCompare(a.assetCode);
        case "purchaseDate_desc": return new Date(b.purchaseDate ?? 0).getTime() - new Date(a.purchaseDate ?? 0).getTime();
        case "createdAt_asc":     return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case "createdAt_desc":    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
    return list;
  }, [searched, statusFilter, sortKey]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems  = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (page > totalPages) setPage(totalPages);
  }, [totalPages, page]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Navigation helpers
  // ─────────────────────────────────────────────────────────────────────────────

  const goList = () => { setViewMode("list"); setActiveItem(null); setFormError(""); };

  const goAdd = () => {
    setActiveItem(null);
    setFormCode("");
    setFormName("");
    setFormCategory("");
    setFormBrand("");
    setFormModel("");
    setFormSerialNumber("");
    setFormPurchaseDate("");
    setFormPurchaseCost("0");
    setFormDepartmentId("");
    setFormAssignedToId("");
    setFormLocation("");
    setFormStatus("Active");
    setFormError("");
    setViewMode("add");
  };

  const goEdit = (item: FixedAssetItem) => {
    setActiveItem(item);
    setFormCode(item.assetCode);
    setFormName(item.assetName);
    setFormCategory(item.assetCategory);
    setFormBrand(item.brand ?? "");
    setFormModel(item.model ?? "");
    setFormSerialNumber(item.serialNumber ?? "");
    setFormPurchaseDate(toDateInput(item.purchaseDate));
    setFormPurchaseCost(String(item.purchaseCost));
    setFormDepartmentId(item.departmentId ?? "");
    setFormAssignedToId(item.assignedToId ?? "");
    setFormLocation(item.location ?? "");
    setFormStatus(item.status);
    setFormError("");
    setViewMode("edit");
  };

  const goView = (item: FixedAssetItem) => {
    setActiveItem(item);
    setViewMode("view");
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Form submit
  // ─────────────────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError("");

    const payload: Record<string, unknown> = {
      assetCode:     formCode.trim(),
      assetName:     formName.trim(),
      assetCategory: formCategory.trim(),
      brand:         formBrand.trim() || null,
      model:         formModel.trim() || null,
      serialNumber:  formSerialNumber.trim() || null,
      purchaseDate:  formPurchaseDate || null,
      purchaseCost:  Number(formPurchaseCost || 0),
      departmentId:  formDepartmentId || null,
      assignedToId:  formAssignedToId || null,
      location:      formLocation.trim() || null,
      status:        formStatus,
    };
    if (viewMode === "edit" && activeItem) payload.id = activeItem.id;

    try {
      const method = viewMode === "edit" ? "PUT" : "POST";
      const res = await fetch("/api/inventory/fixed-assets", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save");
      }

      goList();
      fetchItems();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Toggle status / Delete
  // ─────────────────────────────────────────────────────────────────────────────

  const handleToggleStatus = async (item: FixedAssetItem) => {
    try {
      const res = await fetch("/api/inventory/fixed-assets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to toggle status");
      }
      fetchItems();
    } catch (e: unknown) {
      hotToast.error(e instanceof Error ? e.message : "An error occurred");
    }
  };

  const handleDelete = async (item: FixedAssetItem) => {
    if (!(await customConfirm(`Are you sure you want to delete "${item.assetCode}"? This action cannot be undone.`))) {
      return;
    }
    try {
      const res = await fetch("/api/inventory/fixed-assets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to delete");
      }
      hotToast.success("Fixed Asset deleted");
      fetchItems();
    } catch (e: unknown) {
      hotToast.error(e instanceof Error ? e.message : "An error occurred");
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Shared page header
  // ─────────────────────────────────────────────────────────────────────────────

  const isForm = viewMode === "add" || viewMode === "edit";
  const isView = viewMode === "view";

  const title =
    viewMode === "add" ? "Add Fixed Asset" : viewMode === "edit" ? "Edit Fixed Asset" : viewMode === "view" ? activeItem?.assetCode || "Fixed Asset" : "Fixed Assets";

  const pageHeader = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset sm:inline-flex ${TONES.violet.tile}`}>
          <Armchair size={18} />
        </span>
        <div className="min-w-0">
          <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
            <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
            <span>/</span>
            <Link href="/dashboard/inventory" className="hover:text-slate-600">Inventory</Link>
            <span>/</span>
            {isForm || isView ? (
              <>
                <button type="button" onClick={goList} className="hover:text-slate-600">Fixed Assets</button>
                <span>/</span>
                <span className="text-slate-500">{viewMode === "add" ? "New" : viewMode === "edit" ? "Edit" : "View"}</span>
              </>
            ) : (
              <span className="text-slate-500">Fixed Assets</span>
            )}
          </nav>
          <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500">
            {isForm ? "Fill in the details below and save." : isView ? activeItem?.assetName : "Track company assets, their custodians, and their locations."}
          </p>
        </div>
      </div>

      {viewMode === "list" ? (
        <button id="btn-add-fixed-asset" type="button" onClick={goAdd} className={buttonClass("primary", "md")}>
          <Plus size={14} /> Add Fixed Asset
        </button>
      ) : (
        <button type="button" onClick={goList} className={buttonClass("secondary", "md")}>
          <ArrowLeft size={14} /> Back to list
        </button>
      )}
    </div>
  );

  const selectClass = `${selectTriggerClass} w-full`;
  const optional = <span className="ml-1 font-normal text-slate-400">(optional)</span>;

  // ─────────────────────────────────────────────────────────────────────────────
  // Render — Add / Edit form (inline, no popup)
  // ─────────────────────────────────────────────────────────────────────────────

  if (isForm) {
    const isEdit = viewMode === "edit";
    return (
      <div className="space-y-4 p-4 sm:p-6">
        {pageHeader}

        <form id="fixed-asset-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
              <AlertCircle size={14} />
              <span>{formError}</span>
            </div>
          )}

          <Card icon={Armchair} tone="violet" title="Asset" description="Identification and make of the asset.">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Asset Code" required htmlFor="fixed-asset-code-input">
                <input
                  id="fixed-asset-code-input"
                  type="text"
                  required
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="e.g. FA-0001"
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="Asset Name" required htmlFor="fixed-asset-name-input">
                <input
                  id="fixed-asset-name-input"
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Overhead Crane"
                  className={inputClass}
                />
              </Field>
              <Field label="Asset Category" required htmlFor="fixed-asset-category-input" help={categoryOptions.length ? "Pick an existing category or type a new one." : undefined}>
                <input
                  id="fixed-asset-category-input"
                  type="text"
                  required
                  list="fixed-asset-category-options"
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  placeholder="e.g. Machinery"
                  className={inputClass}
                />
                <datalist id="fixed-asset-category-options">
                  {categoryOptions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label={<>Brand{optional}</>} htmlFor="fixed-asset-brand-input">
                <input
                  id="fixed-asset-brand-input"
                  type="text"
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                  placeholder="e.g. Demag"
                  className={inputClass}
                />
              </Field>
              <Field label={<>Model{optional}</>} htmlFor="fixed-asset-model-input">
                <input
                  id="fixed-asset-model-input"
                  type="text"
                  value={formModel}
                  onChange={(e) => setFormModel(e.target.value)}
                  placeholder="e.g. DR-5T"
                  className={inputClass}
                />
              </Field>
              <Field label={<>Serial Number{optional}</>} htmlFor="fixed-asset-serial-number-input">
                <input
                  id="fixed-asset-serial-number-input"
                  type="text"
                  value={formSerialNumber}
                  onChange={(e) => setFormSerialNumber(e.target.value)}
                  placeholder="e.g. SN-99213"
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>
          </Card>

          <Card icon={Receipt} tone="indigo" title="Purchase">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={<>Purchase Date{optional}</>} htmlFor="fixed-asset-purchase-date-input">
                <input
                  id="fixed-asset-purchase-date-input"
                  type="date"
                  value={formPurchaseDate}
                  onChange={(e) => setFormPurchaseDate(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Purchase Cost" htmlFor="fixed-asset-purchase-cost-input">
                <input
                  id="fixed-asset-purchase-cost-input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formPurchaseCost}
                  onChange={(e) => setFormPurchaseCost(e.target.value)}
                  className={`${inputClass} text-right tabular-nums`}
                />
              </Field>
            </div>
          </Card>

          <Card icon={MapPin} tone="slate" title="Custody & status" description="Who holds the asset, where it sits, and its condition.">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={<>Department{optional}</>} htmlFor="fixed-asset-department-input">
                <SearchableSelect
                  id="fixed-asset-department-input"
                  value={formDepartmentId}
                  onChange={(e) => setFormDepartmentId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select department...</option>
                  {lookups.departments.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label={<>Assigned To{optional}</>} htmlFor="fixed-asset-assigned-to-input">
                <SearchableSelect
                  id="fixed-asset-assigned-to-input"
                  value={formAssignedToId}
                  onChange={(e) => setFormAssignedToId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select employee...</option>
                  {lookups.employees.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label={<>Location{optional}</>} htmlFor="fixed-asset-location-input">
                <input
                  id="fixed-asset-location-input"
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="e.g. Workshop Bay 2"
                  className={inputClass}
                />
              </Field>
              <Field label="Status" className="sm:col-span-2 lg:col-span-3">
                <Segmented<AssetStatus>
                  ariaLabel="Status"
                  size="md"
                  value={formStatus}
                  onChange={setFormStatus}
                  options={ASSET_STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))}
                />
              </Field>
            </div>
          </Card>

          <div className="sticky bottom-2 z-10 flex items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
            <button type="button" onClick={goList} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" form="fixed-asset-form" disabled={submitting} className={buttonClass("primary", "md")}>
              {submitting ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Check size={13} /> {isEdit ? "Update Fixed Asset" : "Save Fixed Asset"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Render — View detail (inline, no popup)
  // ─────────────────────────────────────────────────────────────────────────────

  if (isView && activeItem) {
    const sections: { title: string; icon: typeof Armchair; tone: Tone; rows: { label: string; value: React.ReactNode }[] }[] = [
      {
        title: "Asset",
        icon: Armchair,
        tone: "violet",
        rows: [
          { label: "Asset Code", value: <span className="font-mono">{activeItem.assetCode}</span> },
          { label: "Asset Name", value: activeItem.assetName },
          { label: "Category", value: activeItem.assetCategory || "—" },
          { label: "Brand", value: activeItem.brand || "—" },
          { label: "Model", value: activeItem.model || "—" },
          { label: "Serial Number", value: activeItem.serialNumber ? <span className="font-mono">{activeItem.serialNumber}</span> : "—" },
        ],
      },
      {
        title: "Purchase & custody",
        icon: MapPin,
        tone: "slate",
        rows: [
          { label: "Purchase Date", value: activeItem.purchaseDate ? formatDate(activeItem.purchaseDate) : "—" },
          { label: "Purchase Cost", value: <span className="tabular-nums">{fmtMoney(activeItem.purchaseCost)}</span> },
          { label: "Department", value: activeItem.departmentName || "—" },
          { label: "Assigned To", value: activeItem.assignedToName || "—" },
          { label: "Location", value: activeItem.location || "—" },
          { label: "Created / Updated", value: `${formatDate(activeItem.createdAt)} · ${formatDate(activeItem.updatedAt)}` },
        ],
      },
    ];

    return (
      <div className="space-y-4 p-4 sm:p-6">
        {pageHeader}

        {sections.map((sec, i) => (
          <Card
            key={sec.title}
            icon={sec.icon}
            tone={sec.tone}
            title={sec.title}
            description={i === 0 ? "Read only" : undefined}
            actions={i === 0 ? <StatusBadge status={statusLabel(activeItem.status)} tone={STATUS_TONE[activeItem.status]} /> : undefined}
          >
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {sec.rows.map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
                  <dd className="truncate text-[13px] font-medium text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => goEdit(activeItem)} className={buttonClass("primary", "md")}>
            <Edit2 size={13} /> Edit Fixed Asset
          </button>
          <button type="button" onClick={goList} className={buttonClass("secondary", "md")}>
            Close
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Render — List view
  // ─────────────────────────────────────────────────────────────────────────────

  const hasFilters = search.trim() !== "" || statusFilter !== "All" || categoryFilter !== "All";
  const clearFilters = () => {
    setSearch("");
    setStatusFilter("All");
    setCategoryFilter("All");
    setPage(1);
  };
  const STATUS_TILES: { key: StatusFilter; label: string; tone: Tone }[] = [
    { key: "All", label: "All assets", tone: "indigo" },
    ...ASSET_STATUSES.map((s) => ({ key: s, label: statusLabel(s), tone: STATUS_TONE[s] })),
  ];
  const th = "px-3 py-2 font-medium";

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {pageHeader}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" role="tablist" aria-label="Filter by status">
        {STATUS_TILES.map((t) => {
          const active = statusFilter === t.key;
          const n = loading ? null : statusCounts[t.key];
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStatusFilter(t.key);
                setPage(1);
              }}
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
                {n === null ? "–" : n}
              </span>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-2.5 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-sm">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="fixed-asset-search"
              type="text"
              placeholder="Search code, name, brand, serial, location..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className={`${inputClass} pl-8`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <div className="w-full sm:w-48">
              <SearchableSelect
                id="fixed-asset-category-filter"
                aria-label="Category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All categories</option>
                {categoryOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </SearchableSelect>
            </div>
            <div className="flex w-full items-center gap-1.5 sm:w-52">
              <ArrowUpDown size={13} className="shrink-0 text-slate-400" />
              <SearchableSelect
                id="fixed-asset-sort"
                aria-label="Sort"
                value={sortKey}
                onChange={(e) => {
                  setSortKey(e.target.value as SortKey);
                  setPage(1);
                }}
                className={selectClass}
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </SearchableSelect>
            </div>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className={buttonClass("ghost", "sm")}>
                Clear filters
              </button>
            )}
          </div>
        </div>

        {errorMsg && <ErrorBlock message={errorMsg} />}

        {loading ? (
          <LoadingBlock label="Loading fixed assets..." />
        ) : filtered.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No fixed assets match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={Armchair}
              tone="violet"
              title="No fixed assets yet"
              description="Register machinery, tools and equipment to track who holds them and where they are."
              action={
                <button type="button" onClick={goAdd} className={buttonClass("primary", "md")}>
                  <Plus size={14} /> Add Fixed Asset
                </button>
              }
            />
          )
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="py-2 pl-4 pr-3 font-medium">Asset</th>
                    <th className={`${th} hidden md:table-cell`}>Category</th>
                    <th className={`${th} hidden xl:table-cell`}>Brand / Model</th>
                    <th className={`${th} hidden lg:table-cell`}>Purchased</th>
                    <th className={`${th} hidden text-right sm:table-cell`}>Cost</th>
                    <th className={`${th} hidden lg:table-cell`}>Custodian</th>
                    <th className={th}>Status</th>
                    <th className="px-4 py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageItems.map((item) => {
                    const active = item.status === "Active";
                    const retired = item.status === "Disposed" || item.status === "Inactive";
                    return (
                      <tr
                        key={item.id}
                        className={`group align-top transition-colors hover:bg-indigo-50/40 ${
                          item.status === "Under Maintenance" ? "bg-amber-50/30 shadow-[inset_3px_0_0_0_rgb(245_158_11)]" : ""
                        }`}
                      >
                        <td className="py-2 pl-4 pr-3">
                          <button type="button" onClick={() => goView(item)} className="flex min-w-0 max-w-[280px] items-center gap-2.5 text-left" title="View details">
                            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${retired ? TONES.slate.tile : TONES.violet.tile}`}>
                              <Armchair size={13} />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-mono text-[13px] font-semibold text-indigo-600 group-hover:text-indigo-800 group-hover:underline">
                                {item.assetCode}
                              </span>
                              <span className={`block truncate text-[11px] ${retired ? "text-slate-400 line-through decoration-slate-300" : "text-slate-500"}`} title={item.assetName}>
                                {item.assetName}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td className="hidden px-3 py-2 text-slate-600 md:table-cell">{item.assetCategory || "—"}</td>
                        <td className="hidden max-w-[200px] px-3 py-2 xl:table-cell">
                          <p className="truncate text-slate-700">{[item.brand, item.model].filter(Boolean).join(" / ") || "—"}</p>
                          {item.serialNumber && <p className="truncate font-mono text-[11px] text-slate-500">SN {item.serialNumber}</p>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-600 lg:table-cell">
                          {item.purchaseDate ? formatDate(item.purchaseDate) : "—"}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700 sm:table-cell">{fmtMoney(item.purchaseCost)}</td>
                        <td className="hidden max-w-[200px] px-3 py-2 lg:table-cell">
                          <p className="truncate text-slate-700">{item.assignedToName || item.departmentName || "—"}</p>
                          {(item.assignedToName && item.departmentName) || item.location ? (
                            <p className="truncate text-[11px] text-slate-500">
                              {[item.assignedToName ? item.departmentName : null, item.location].filter(Boolean).join(" · ")}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={statusLabel(item.status)} tone={STATUS_TONE[item.status]} />
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex items-center justify-end gap-1 lg:opacity-75 lg:group-hover:opacity-100">
                            <button type="button" onClick={() => goView(item)} className={buttonClass("ghost", "sm", "w-7 px-0")} title="View" aria-label="View">
                              <Eye size={13} />
                            </button>
                            <button type="button" onClick={() => goEdit(item)} className={buttonClass("ghost", "sm", "w-7 px-0")} title="Edit" aria-label="Edit">
                              <Edit2 size={13} />
                            </button>
                            <button
                              id={`btn-toggle-${item.id}`}
                              type="button"
                              onClick={() => handleToggleStatus(item)}
                              className={buttonClass(
                                "ghost",
                                "sm",
                                `w-7 px-0 ${active ? "hover:bg-amber-50 hover:text-amber-600" : "hover:bg-emerald-50 hover:text-emerald-600"}`
                              )}
                              title={active ? "Deactivate" : "Set Active"}
                              aria-label={active ? "Deactivate" : "Set Active"}
                            >
                              <Power size={13} />
                            </button>
                            <button
                              id={`btn-delete-${item.id}`}
                              type="button"
                              onClick={() => handleDelete(item)}
                              className={buttonClass("ghost", "sm", "w-7 px-0 hover:bg-rose-50 hover:text-rose-600")}
                              title="Delete"
                              aria-label="Delete"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination footer */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
              <span>
                Showing{" "}
                <span className="font-medium tabular-nums text-slate-700">
                  {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–{Math.min(page * PAGE_SIZE, filtered.length)}
                </span>{" "}
                of <span className="font-medium tabular-nums text-slate-700">{filtered.length}</span>
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    id="fixed-asset-prev-page"
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className={buttonClass("secondary", "xs", "w-6 px-0")}
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={13} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1)
                    .reduce<(number | "...")[]>((acc, p, i, arr) => {
                      if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("...");
                      acc.push(p);
                      return acc;
                    }, [])
                    .map((p, i) =>
                      p === "..." ? (
                        <span key={`ellipsis-${i}`} className="px-1 text-slate-400">…</span>
                      ) : (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPage(p as number)}
                          className={buttonClass(page === p ? "primary" : "secondary", "xs", "min-w-6 tabular-nums")}
                          aria-current={page === p ? "page" : undefined}
                        >
                          {p}
                        </button>
                      )
                    )}
                  <button
                    id="fixed-asset-next-page"
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className={buttonClass("secondary", "xs", "w-6 px-0")}
                    aria-label="Next page"
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function fmtMoney(n: number) {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
