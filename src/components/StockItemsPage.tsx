"use client";
import { SearchableSelect } from "@/components/SearchableSelect";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import { useEffect, useState, useMemo } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  Info,
  Loader2,
  Package,
  Plus,
  Power,
  Search,
  SearchX,
  Trash2,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  Segmented,
  StatusBadge,
  TONES,
  buttonClass,
  inputClass,
  readOnlyClass,
  selectTriggerClass,
  type Tone,
} from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ItemType = "RAW_MATERIAL" | "CONSUMABLE";

interface StockItem {
  id: string;
  itemType: ItemType;
  materialProfileId: string;
  code: string;
  name: string;
  categoryId: string;
  categoryName: string;
  materialTypeId: string | null;
  materialTypeName: string | null;
  grade: string | null;
  uomId: string;
  uomName: string;
  openingStock: number;
  openingPieces: number;
  currentStock: number;
  currentPieces: number;
  pieceUom: string;
  reorderLevel: number;
  unitCost: number;
  supplierId: string | null;
  supplierName: string | null;
  warehouse: string | null;
  status: "Active" | "Inactive";
  createdAt: string;
  updatedAt: string;
}

interface LookupOption {
  id: string;
  label: string;
}

interface MaterialProfileOption extends LookupOption {
  partNo: string;
  description: string;
  categoryId: string;
  categoryName: string;
  /** Non-null when another stock item already claims this material. */
  takenBy: ItemType | null;
}

interface Lookups {
  materialProfiles: MaterialProfileOption[];
  categories: LookupOption[];
  materialTypes: LookupOption[];
  uoms: LookupOption[];
  suppliers: LookupOption[];
}

export interface StockItemsPageConfig {
  itemType: ItemType;
  /** "Raw Material" — singular, title case. */
  noun: string;
  /** "Raw Materials" — plural, used for the list heading and breadcrumb. */
  nounPlural: string;
  apiPath: string;
  /** Slug used for element ids, e.g. "raw-material". */
  idPrefix: string;
  icon: LucideIcon;
  subtitle: string;
  /** Raw materials call it Standard Cost; consumables call it Unit Cost. */
  costLabel: string;
  /** Material Type and Grade are raw-material-only concepts. */
  showMaterialTypeAndGrade: boolean;
  codeLabel: string;
  nameLabel: string;
  /** Accent for the header icon and item tiles. */
  tone: Tone;
}

type SortKey = "code_asc" | "code_desc" | "createdAt_desc" | "createdAt_asc" | "currentStock_asc";
type StatusFilter = "All" | "Active" | "Low" | "Inactive";
type ViewMode = "list" | "add" | "edit" | "view";

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "createdAt_desc",   label: "Newest First" },
  { value: "createdAt_asc",    label: "Oldest First" },
  { value: "code_asc",         label: "Code A → Z" },
  { value: "code_desc",        label: "Code Z → A" },
  { value: "currentStock_asc", label: "Lowest Stock First" },
];

const EMPTY_LOOKUPS: Lookups = {
  materialProfiles: [],
  categories: [],
  materialTypes: [],
  uoms: [],
  suppliers: [],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** At or below the reorder level the item needs replenishing — the table flags it. */
function isLowStock(item: StockItem) {
  return item.reorderLevel > 0 && item.currentStock <= item.reorderLevel;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function StockItemsPage({ config }: { config: StockItemsPageConfig }) {
  const { tone, icon: Icon } = config;

  // ── Data state ──
  const [items, setItems]       = useState<StockItem[]>([]);
  const [lookups, setLookups]   = useState<Lookups>(EMPTY_LOOKUPS);
  const [loading, setLoading]   = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // ── View mode ──
  const [viewMode, setViewMode]     = useState<ViewMode>("list");
  const [activeItem, setActiveItem] = useState<StockItem | null>(null);

  // ── List controls ──
  const [search, setSearch]                 = useState("");
  const [statusFilter, setStatusFilter]     = useState<StatusFilter>("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [sortKey, setSortKey]               = useState<SortKey>("createdAt_desc");
  const [page, setPage]                     = useState(1);

  // ── Form state ──
  /** "new" lets the user type a material; "existing" attaches to one already in the master. */
  const [formMaterialSource, setFormMaterialSource]       = useState<"new" | "existing">("new");
  const [formMaterialCode, setFormMaterialCode]           = useState("");
  const [formMaterialName, setFormMaterialName]           = useState("");
  const [formCategoryId, setFormCategoryId]               = useState("");
  const [formShape, setFormShape]                         = useState("");
  const [formSize, setFormSize]                           = useState("");
  const [formMaterialProfileId, setFormMaterialProfileId] = useState("");
  const [formMaterialTypeId, setFormMaterialTypeId]       = useState("");
  const [formGrade, setFormGrade]                         = useState("");
  const [formUomId, setFormUomId]                         = useState("");
  const [formOpeningStock, setFormOpeningStock]           = useState("0");
  const [formOpeningPieces, setFormOpeningPieces]         = useState("0");
  const [formReorderLevel, setFormReorderLevel]           = useState("0");
  const [formUnitCost, setFormUnitCost]                   = useState("0");
  const [formSupplierId, setFormSupplierId]               = useState("");
  const [formWarehouse, setFormWarehouse]                 = useState("");
  const [formStatus, setFormStatus]                       = useState<"Active" | "Inactive">("Active");
  const [submitting, setSubmitting]                       = useState(false);
  const [formError, setFormError]                         = useState("");

  // ─────────────────────────────────────────────────────────────────────────────
  // Fetch
  // ─────────────────────────────────────────────────────────────────────────────

  const fetchItems = async () => {
    try {
      const res = await fetch(config.apiPath);
      if (!res.ok) throw new Error(`Failed to load ${config.nounPlural.toLowerCase()}`);
      const data: StockItem[] = await res.json();
      setItems(data);
      setErrorMsg("");
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : `Failed to load ${config.nounPlural.toLowerCase()}`);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLookups();
  }, []);

  // ─────────────────────────────────────────────────────────────────────────────
  // Derived
  // ─────────────────────────────────────────────────────────────────────────────

  const selectedProfile = useMemo(
    () => lookups.materialProfiles.find((m) => m.id === formMaterialProfileId) ?? null,
    [lookups.materialProfiles, formMaterialProfileId]
  );

  /** Materials already claimed by another stock item are not offered again. */
  const availableProfiles = useMemo(
    () =>
      lookups.materialProfiles.filter(
        (m) => !m.takenBy || m.id === activeItem?.materialProfileId
      ),
    [lookups.materialProfiles, activeItem]
  );

  /** Search and category narrow the list; the status tiles count within that. */
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (categoryFilter === "All" || i.categoryId === categoryFilter) &&
        (!q ||
          [i.code, i.name, i.categoryName, i.materialTypeName, i.grade, i.supplierName, i.warehouse].some((v) =>
            v?.toLowerCase().includes(q)
          ))
    );
  }, [items, search, categoryFilter]);

  const statusCounts = useMemo(
    () => ({
      All: searched.length,
      Active: searched.filter((i) => i.status === "Active").length,
      Low: searched.filter((i) => i.status === "Active" && isLowStock(i)).length,
      Inactive: searched.filter((i) => i.status !== "Active").length,
    }),
    [searched]
  );

  const filtered = useMemo(() => {
    let list = [...searched];
    if (statusFilter === "Active") list = list.filter((i) => i.status === "Active");
    if (statusFilter === "Inactive") list = list.filter((i) => i.status !== "Active");
    if (statusFilter === "Low") list = list.filter((i) => i.status === "Active" && isLowStock(i));
    list.sort((a, b) => {
      switch (sortKey) {
        case "code_asc":         return a.code.localeCompare(b.code);
        case "code_desc":        return b.code.localeCompare(a.code);
        case "currentStock_asc": return a.currentStock - b.currentStock;
        case "createdAt_asc":    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case "createdAt_desc":   return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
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
    setFormMaterialSource("new");
    setFormMaterialCode("");
    setFormMaterialName("");
    setFormCategoryId("");
    setFormShape("");
    setFormSize("");
    setFormMaterialProfileId("");
    setFormMaterialTypeId("");
    setFormGrade("");
    setFormUomId("");
    setFormOpeningStock("0");
    setFormOpeningPieces("0");
    setFormReorderLevel("0");
    setFormUnitCost("0");
    setFormSupplierId("");
    setFormWarehouse("");
    setFormStatus("Active");
    setFormError("");
    setViewMode("add");
  };

  const goEdit = (item: StockItem) => {
    setActiveItem(item);
    // An existing record is already bound to its material; that link is locked.
    setFormMaterialSource("existing");
    setFormMaterialCode(item.code);
    setFormMaterialName(item.name);
    setFormCategoryId(item.categoryId);
    setFormShape("");
    setFormSize("");
    setFormMaterialProfileId(item.materialProfileId);
    setFormMaterialTypeId(item.materialTypeId ?? "");
    setFormGrade(item.grade ?? "");
    setFormUomId(item.uomId);
    setFormOpeningStock(String(item.openingStock));
    setFormOpeningPieces(String(item.openingPieces ?? 0));
    setFormReorderLevel(String(item.reorderLevel));
    setFormUnitCost(String(item.unitCost));
    setFormSupplierId(item.supplierId ?? "");
    setFormWarehouse(item.warehouse ?? "");
    setFormStatus(item.status);
    setFormError("");
    setViewMode("edit");
  };

  const goView = (item: StockItem) => {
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

    const isNewMaterial = formMaterialSource === "new" && viewMode === "add";

    const payload: Record<string, unknown> = {
      // Either attach to an existing material, or hand the server the fields to
      // create one. Editing always keeps the material it is already bound to.
      ...(isNewMaterial
        ? {
            newMaterial: {
              materialCode: formMaterialCode.trim(),
              materialName: formMaterialName.trim(),
              categoryId:   formCategoryId,
              shape:        formShape.trim(),
              size:         formSize.trim() || null,
            },
          }
        : { materialProfileId: formMaterialProfileId }),
      materialTypeId:    config.showMaterialTypeAndGrade ? formMaterialTypeId || null : null,
      grade:             config.showMaterialTypeAndGrade ? formGrade.trim() || null : null,
      uomId:             formUomId,
      openingStock:      Number(formOpeningStock || 0),
      openingPieces:     Number(formOpeningPieces || 0),
      reorderLevel:      Number(formReorderLevel || 0),
      unitCost:          Number(formUnitCost || 0),
      supplierId:        formSupplierId || null,
      warehouse:         formWarehouse.trim() || null,
      status:            formStatus,
    };
    if (viewMode === "edit" && activeItem) payload.id = activeItem.id;

    try {
      const method = viewMode === "edit" ? "PUT" : "POST";
      const res = await fetch(config.apiPath, {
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
      fetchLookups();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setSubmitting(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────────
  // Toggle status / Delete
  // ─────────────────────────────────────────────────────────────────────────────

  const handleToggleStatus = async (item: StockItem) => {
    try {
      const res = await fetch(config.apiPath, {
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

  const handleDelete = async (item: StockItem) => {
    if (!(await customConfirm(`Are you sure you want to delete "${item.code}"? This action cannot be undone.`))) {
      return;
    }
    try {
      const res = await fetch(config.apiPath, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to delete");
      }
      hotToast.success(`${config.noun} deleted`);
      fetchItems();
      fetchLookups();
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
    viewMode === "add" ? `Add ${config.noun}` : viewMode === "edit" ? `Edit ${config.noun}` : viewMode === "view" ? activeItem?.code || config.noun : config.nounPlural;

  const pageHeader = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset sm:inline-flex ${TONES[tone].tile}`}>
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
            <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
            <span>/</span>
            <Link href="/dashboard/inventory" className="hover:text-slate-600">Inventory</Link>
            <span>/</span>
            {isForm || isView ? (
              <>
                <button type="button" onClick={goList} className="hover:text-slate-600">{config.nounPlural}</button>
                <span>/</span>
                <span className="text-slate-500">{viewMode === "add" ? "New" : viewMode === "edit" ? "Edit" : "View"}</span>
              </>
            ) : (
              <span className="text-slate-500">{config.nounPlural}</span>
            )}
          </nav>
          <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500">
            {isForm ? "Fill in the details below and save." : isView ? activeItem?.name : config.subtitle}
          </p>
        </div>
      </div>

      {viewMode === "list" ? (
        <button id={`btn-add-${config.idPrefix}`} type="button" onClick={goAdd} className={buttonClass("primary", "md")}>
          <Plus size={14} /> Add {config.noun}
        </button>
      ) : (
        <button type="button" onClick={goList} className={buttonClass("secondary", "md")}>
          <ArrowLeft size={14} /> Back to list
        </button>
      )}
    </div>
  );

  const selectClass = `${selectTriggerClass} w-full`;
  const lockedTag = <Badge tone="slate" className="ml-1.5 align-middle">locked</Badge>;
  const optional = <span className="ml-1 font-normal text-slate-400">(optional)</span>;

  // ─────────────────────────────────────────────────────────────────────────────
  // Render — Add / Edit form (inline, no popup)
  // ─────────────────────────────────────────────────────────────────────────────

  if (isForm) {
    const isEdit = viewMode === "edit";
    const attachExisting = formMaterialSource === "existing" && viewMode === "add";
    const uomLabel = lookups.uoms.find((u) => u.id === formUomId)?.label ?? "";

    return (
      <div className="space-y-4 p-4 sm:p-6">
        {pageHeader}

        <form id={`${config.idPrefix}-form`} onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-medium text-rose-700">
              <AlertCircle size={14} />
              <span>{formError}</span>
            </div>
          )}

          <Card
            icon={Icon}
            tone={tone}
            title="Material"
            description={isEdit ? "Bound to its Material Profile; code, name and category are locked." : "Create a new material or attach to one already in the master."}
            actions={
              viewMode === "add" ? (
                <Segmented<"new" | "existing">
                  ariaLabel="Material source"
                  value={formMaterialSource}
                  onChange={setFormMaterialSource}
                  options={[
                    { value: "new", label: "New material" },
                    { value: "existing", label: "Existing material" },
                  ]}
                />
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {attachExisting ? (
                <>
                  <Field label="Material" required htmlFor={`${config.idPrefix}-material-input`} help="Materials that already have a stock record are not listed." className="sm:col-span-2">
                    <SearchableSelect
                      id={`${config.idPrefix}-material-input`}
                      required
                      value={formMaterialProfileId}
                      onChange={(e) => setFormMaterialProfileId(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">Select material...</option>
                      {availableProfiles.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </SearchableSelect>
                  </Field>
                  <Field label="Category">
                    <div className={readOnlyClass + " leading-8"}>{selectedProfile?.categoryName || "Select a material first"}</div>
                  </Field>
                </>
              ) : (
                <>
                  <Field label={<>{config.codeLabel}{isEdit && lockedTag}</>} required htmlFor={`${config.idPrefix}-code-input`}>
                    <input
                      id={`${config.idPrefix}-code-input`}
                      type="text"
                      required
                      disabled={isEdit}
                      value={formMaterialCode}
                      onChange={(e) => setFormMaterialCode(e.target.value)}
                      placeholder={config.itemType === "RAW_MATERIAL" ? "e.g. RM-0001" : "e.g. CN-0001"}
                      className={`${inputClass} font-mono`}
                    />
                  </Field>
                  <Field label={<>{config.nameLabel}{isEdit && lockedTag}</>} required htmlFor={`${config.idPrefix}-name-input`}>
                    <input
                      id={`${config.idPrefix}-name-input`}
                      type="text"
                      required
                      disabled={isEdit}
                      value={formMaterialName}
                      onChange={(e) => setFormMaterialName(e.target.value)}
                      placeholder={config.itemType === "RAW_MATERIAL" ? "e.g. Mild Steel Plate" : "e.g. Welding Electrode 3.2mm"}
                      className={inputClass}
                    />
                  </Field>
                  <Field label={<>Category{isEdit && lockedTag}</>} required htmlFor={`${config.idPrefix}-category-input`}>
                    <SearchableSelect
                      id={`${config.idPrefix}-category-input`}
                      required
                      disabled={isEdit}
                      value={formCategoryId}
                      onChange={(e) => setFormCategoryId(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">Select category...</option>
                      {lookups.categories.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </SearchableSelect>
                  </Field>
                  {viewMode === "add" && (
                    <>
                      {/* Shape — required by the Material Profile master */}
                      <Field label="Shape" required htmlFor={`${config.idPrefix}-shape-input`}>
                        <input
                          id={`${config.idPrefix}-shape-input`}
                          type="text"
                          required
                          value={formShape}
                          onChange={(e) => setFormShape(e.target.value)}
                          placeholder="e.g. PLATE, ROUND BAR"
                          className={inputClass}
                        />
                      </Field>
                      <Field label={<>Size{optional}</>} htmlFor={`${config.idPrefix}-size-input`}>
                        <input
                          id={`${config.idPrefix}-size-input`}
                          type="text"
                          value={formSize}
                          onChange={(e) => setFormSize(e.target.value)}
                          placeholder="e.g. 50MM"
                          className={inputClass}
                        />
                      </Field>
                    </>
                  )}
                </>
              )}

              {config.showMaterialTypeAndGrade && (
                <>
                  <Field label={<>Material Type{optional}</>} htmlFor={`${config.idPrefix}-type-input`}>
                    <SearchableSelect
                      id={`${config.idPrefix}-type-input`}
                      value={formMaterialTypeId}
                      onChange={(e) => setFormMaterialTypeId(e.target.value)}
                      className={selectClass}
                    >
                      <option value="">Select material type...</option>
                      {lookups.materialTypes.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </SearchableSelect>
                  </Field>
                  <Field label={<>Grade{optional}</>} htmlFor={`${config.idPrefix}-grade-input`}>
                    <input
                      id={`${config.idPrefix}-grade-input`}
                      type="text"
                      value={formGrade}
                      onChange={(e) => setFormGrade(e.target.value)}
                      placeholder="e.g. S355JR"
                      className={inputClass}
                    />
                  </Field>
                </>
              )}
            </div>
          </Card>

          <Card icon={Package} tone="indigo" title="Stock & cost" description="Opening stock, replenishment level and costing.">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="UOM" required htmlFor={`${config.idPrefix}-uom-input`}>
                <SearchableSelect
                  id={`${config.idPrefix}-uom-input`}
                  required
                  value={formUomId}
                  onChange={(e) => setFormUomId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select UOM...</option>
                  {lookups.uoms.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label="Opening Pieces" htmlFor={`${config.idPrefix}-opening-pieces-input`} help="Count in the purchase UOM (PCS, NOS…).">
                <NumberInput id={`${config.idPrefix}-opening-pieces-input`} value={formOpeningPieces} onChange={setFormOpeningPieces} suffix={activeItem?.pieceUom || "PCS"} min="0" />
              </Field>
              <Field label="Opening Stock" htmlFor={`${config.idPrefix}-opening-stock-input`}>
                <NumberInput id={`${config.idPrefix}-opening-stock-input`} value={formOpeningStock} onChange={setFormOpeningStock} suffix={uomLabel} />
              </Field>
              <Field label="Reorder Level" htmlFor={`${config.idPrefix}-reorder-level-input`} help="Flagged as low stock at or below this.">
                <NumberInput id={`${config.idPrefix}-reorder-level-input`} value={formReorderLevel} onChange={setFormReorderLevel} suffix={uomLabel} min="0" />
              </Field>
              <Field label={config.costLabel} htmlFor={`${config.idPrefix}-cost-input`}>
                <NumberInput id={`${config.idPrefix}-cost-input`} value={formUnitCost} onChange={setFormUnitCost} min="0" />
              </Field>
            </div>
          </Card>

          <Card icon={Warehouse} tone="slate" title="Sourcing & status">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={<>Supplier{optional}</>} htmlFor={`${config.idPrefix}-supplier-input`}>
                <SearchableSelect
                  id={`${config.idPrefix}-supplier-input`}
                  value={formSupplierId}
                  onChange={(e) => setFormSupplierId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select supplier...</option>
                  {lookups.suppliers.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label={<>Warehouse{optional}</>} htmlFor={`${config.idPrefix}-warehouse-input`}>
                <input
                  id={`${config.idPrefix}-warehouse-input`}
                  type="text"
                  value={formWarehouse}
                  onChange={(e) => setFormWarehouse(e.target.value)}
                  placeholder="e.g. Main Store"
                  className={inputClass}
                />
              </Field>
              <Field label="Status">
                <Segmented<"Active" | "Inactive">
                  ariaLabel="Status"
                  size="md"
                  value={formStatus}
                  onChange={setFormStatus}
                  options={[
                    { value: "Active", label: "Active" },
                    { value: "Inactive", label: "Deactive" },
                  ]}
                />
              </Field>
            </div>
          </Card>

          {/* Derived-stock note */}
          <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs leading-relaxed text-sky-800">
            <Info size={14} className="mt-0.5 shrink-0" />
            <p>
              Current stock is not entered here. It is calculated as Opening Stock + Goods Received − Returns − Work Order demand, the same
              figure Inventory Summary reports.
              {viewMode === "add" && formMaterialSource === "new" && <> Saving also adds this material to the Material Profile master.</>}
            </p>
          </div>

          <div className="sticky bottom-2 z-10 flex items-center justify-end gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
            <button type="button" onClick={goList} className={buttonClass("secondary", "md")}>
              Cancel
            </button>
            <button type="submit" form={`${config.idPrefix}-form`} disabled={submitting} className={buttonClass("primary", "md")}>
              {submitting ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Saving...
                </>
              ) : (
                <>
                  <Check size={13} /> {isEdit ? `Update ${config.noun}` : `Save ${config.noun}`}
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
    const uom = activeItem.uomName;
    const low = isLowStock(activeItem);
    const details: { label: string; value: React.ReactNode }[] = [
      { label: config.codeLabel, value: <span className="font-mono">{activeItem.code || "—"}</span> },
      { label: config.nameLabel, value: activeItem.name },
      { label: "Category", value: activeItem.categoryName || "—" },
      ...(config.showMaterialTypeAndGrade
        ? [
            { label: "Material Type", value: activeItem.materialTypeName || "—" },
            { label: "Grade", value: activeItem.grade || "—" },
          ]
        : []),
      { label: "UOM", value: uom || "—" },
      { label: config.costLabel, value: fmtNum(activeItem.unitCost) },
      { label: "Supplier", value: activeItem.supplierName || "—" },
      { label: "Warehouse", value: activeItem.warehouse || "—" },
      { label: "Created", value: formatDate(activeItem.createdAt) },
      { label: "Updated", value: formatDate(activeItem.updatedAt) },
    ];
    const pieceUom = activeItem.pieceUom;
    const stats: { label: string; value: number; pieces?: number; tone: Tone; hint?: string }[] = [
      { label: "Current stock", value: activeItem.currentStock, pieces: activeItem.currentPieces, tone: low ? "rose" : "emerald", hint: low ? "At or below reorder level" : undefined },
      { label: "Opening stock", value: activeItem.openingStock, pieces: activeItem.openingPieces, tone: "slate" },
      { label: "Reorder level", value: activeItem.reorderLevel, tone: "amber" },
    ];

    return (
      <div className="space-y-4 p-4 sm:p-6">
        {pageHeader}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {stats.map((st) => (
            <div key={st.label} className="relative overflow-hidden rounded-lg border border-slate-200 bg-white px-3 py-2 pl-3.5">
              <span className={`absolute inset-y-0 left-0 w-[3px] ${TONES[st.tone].bar}`} />
              <p className="text-[11px] font-medium text-slate-500">{st.label}</p>
              {pieceUom && st.pieces !== undefined ? (
                <>
                  <p className="text-base font-semibold tabular-nums text-slate-900">
                    {fmtNum(st.pieces)}
                    <span className="ml-1 text-[11px] font-normal uppercase text-slate-400">{pieceUom}</span>
                  </p>
                  <p className="text-xs tabular-nums text-slate-500">
                    {fmtNum(st.value)}
                    {uom && <span className="ml-1 text-[10px] uppercase text-slate-400">{uom}</span>}
                  </p>
                </>
              ) : (
                <p className="text-base font-semibold tabular-nums text-slate-900">
                  {fmtNum(st.value)}
                  {uom && <span className="ml-1 text-[11px] font-normal uppercase text-slate-400">{uom}</span>}
                </p>
              )}
              {st.hint && <p className="text-[11px] text-rose-600">{st.hint}</p>}
            </div>
          ))}
        </div>

        <Card
          icon={Icon}
          tone={tone}
          title={`${config.noun} details`}
          description="Read only"
          actions={<StatusBadge status={activeItem.status === "Active" ? "Active" : "Deactive"} tone={activeItem.status === "Active" ? "emerald" : "slate"} />}
        >
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
            {details.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
                <dd className="truncate text-[13px] font-medium text-slate-900">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => goEdit(activeItem)} className={buttonClass("primary", "md")}>
            <Edit2 size={13} /> Edit {config.noun}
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
  const STATUS_TILES: { key: StatusFilter; label: string; tone: Tone; hint: string }[] = [
    { key: "All", label: `All ${config.nounPlural.toLowerCase()}`, tone: "indigo", hint: "" },
    { key: "Active", label: "Active", tone: "emerald", hint: "" },
    { key: "Low", label: "Low stock", tone: "rose", hint: "Active items at or below their reorder level" },
    { key: "Inactive", label: "Deactive", tone: "slate", hint: "" },
  ];
  const th = "whitespace-nowrap px-3 py-2 font-medium";

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {pageHeader}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label="Filter by status">
        {STATUS_TILES.map((t) => {
          const active = statusFilter === t.key;
          const n = loading ? null : statusCounts[t.key];
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              title={t.hint || undefined}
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
              id={`${config.idPrefix}-search`}
              type="text"
              placeholder="Search code, name, supplier, warehouse..."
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
                id={`${config.idPrefix}-category-filter`}
                aria-label="Category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
              >
                <option value="All">All categories</option>
                {lookups.categories.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </SearchableSelect>
            </div>
            <div className="flex w-full items-center gap-1.5 sm:w-52">
              <ArrowUpDown size={13} className="shrink-0 text-slate-400" />
              <SearchableSelect
                id={`${config.idPrefix}-sort`}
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
          <LoadingBlock label={`Loading ${config.nounPlural.toLowerCase()}...`} />
        ) : filtered.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title={`No ${config.nounPlural.toLowerCase()} match these filters`}
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={Icon}
              tone={tone}
              title={`No ${config.nounPlural.toLowerCase()} yet`}
              description={`Add a ${config.noun.toLowerCase()} to start tracking its stock and reorder level.`}
              action={
                <button type="button" onClick={goAdd} className={buttonClass("primary", "md")}>
                  <Plus size={14} /> Add {config.noun}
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
                    <th className="whitespace-nowrap py-2 pl-4 pr-3 font-medium">{config.noun}</th>
                    <th className={`${th} hidden md:table-cell`}>Category</th>
                    {config.showMaterialTypeAndGrade && <th className={`${th} hidden xl:table-cell`}>Type / Grade</th>}
                    <th className={`${th} text-right`}>Current Stock</th>
                    <th className={`${th} hidden text-right sm:table-cell`}>Reorder</th>
                    <th className={`${th} hidden text-right lg:table-cell`}>{config.costLabel}</th>
                    <th className={`${th} hidden lg:table-cell`}>Supplier / Store</th>
                    <th className={th}>Status</th>
                    <th className="px-4 py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pageItems.map((item) => {
                    const low = item.status === "Active" && isLowStock(item);
                    const inactive = item.status !== "Active";
                    return (
                      <tr
                        key={item.id}
                        className={`group align-top transition-colors hover:bg-indigo-50/40 ${low ? "bg-rose-50/40 shadow-[inset_3px_0_0_0_rgb(244_63_94)]" : ""} ${inactive ? "text-slate-400" : ""}`}
                      >
                        <td className="py-2 pl-4 pr-3">
                          <button type="button" onClick={() => goView(item)} className="flex min-w-0 max-w-[280px] items-center gap-2.5 text-left" title="View details">
                            <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${TONES[tone].tile}`}>
                              <Icon size={13} />
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-mono text-[13px] font-semibold text-indigo-600 group-hover:text-indigo-800 group-hover:underline">
                                {item.code || "—"}
                              </span>
                              <span className="block truncate text-[11px] text-slate-500" title={item.name}>{item.name}</span>
                            </span>
                          </button>
                        </td>
                        <td className="hidden px-3 py-2 text-slate-600 md:table-cell">{item.categoryName || "—"}</td>
                        {config.showMaterialTypeAndGrade && (
                          <td className="hidden px-3 py-2 xl:table-cell">
                            <p className="text-slate-700">{item.materialTypeName || "—"}</p>
                            {item.grade && <p className="text-[11px] text-slate-500">{item.grade}</p>}
                          </td>
                        )}
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {item.pieceUom ? (
                            <>
                              <span className={`font-semibold tabular-nums ${low ? "text-rose-600" : "text-slate-900"}`}>{fmtNum(item.currentPieces)}</span>
                              <span className="ml-1 text-[10px] uppercase text-slate-400">{item.pieceUom}</span>
                              <p className="text-[11px] tabular-nums text-slate-500">
                                {fmtNum(item.currentStock)}
                                {item.uomName && <span className="ml-1 text-[10px] uppercase text-slate-400">{item.uomName}</span>}
                              </p>
                            </>
                          ) : (
                            <>
                              <span className={`font-semibold tabular-nums ${low ? "text-rose-600" : "text-slate-900"}`}>{fmtNum(item.currentStock)}</span>
                              {item.uomName && <span className="ml-1 text-[10px] uppercase text-slate-400">{item.uomName}</span>}
                            </>
                          )}
                          {low && <p className="text-[11px] text-rose-600">Low stock</p>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600 sm:table-cell">
                          {item.reorderLevel > 0 ? fmtNum(item.reorderLevel) : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-700 lg:table-cell">{fmtNum(item.unitCost)}</td>
                        <td className="hidden max-w-[200px] px-3 py-2 lg:table-cell">
                          <p className="truncate text-slate-700" title={item.supplierName ?? undefined}>{item.supplierName || "—"}</p>
                          {item.warehouse && <p className="truncate text-[11px] text-slate-500">{item.warehouse}</p>}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge status={inactive ? "Deactive" : "Active"} tone={inactive ? "slate" : "emerald"} />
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
                                `w-7 px-0 ${inactive ? "hover:bg-emerald-50 hover:text-emerald-600" : "hover:bg-amber-50 hover:text-amber-600"}`
                              )}
                              title={inactive ? "Activate" : "Deactivate"}
                              aria-label={inactive ? "Activate" : "Deactivate"}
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
                    id={`${config.idPrefix}-prev-page`}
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
                    id={`${config.idPrefix}-next-page`}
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

function fmtNum(n: number) {
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Numeric input with an optional unit suffix inside the box. */
function NumberInput({ id, value, onChange, suffix, min }: { id: string; value: string; onChange: (v: string) => void; suffix?: string; min?: string }) {
  return (
    <div className="relative">
      <input
        id={id}
        type="number"
        step="0.01"
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} text-right tabular-nums ${suffix ? "pr-12" : ""}`}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] uppercase text-slate-400">{suffix}</span>
      )}
    </div>
  );
}
