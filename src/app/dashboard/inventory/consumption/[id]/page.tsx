"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { AlertCircle, Check, ClipboardList, Info, Loader2, PackageMinus, Plus, Save, Trash2 } from "lucide-react";
import { canCreate, canEdit } from "@/lib/access";
import { SearchableSelect } from "@/components/SearchableSelect";
import {
  Card,
  DocumentNoField,
  Field,
  StatusBadge,
  buttonClass,
  iconButtonDangerClass,
  inputClass,
  inputSmClass,
  selectTriggerClass,
  selectTriggerSmClass,
  type Tone,
  useNextDocumentNo,
} from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";

const MODULE = "MATERIAL_CONSUMPTION";
const API = "/api/inventory/consumption";
const LIST = "/dashboard/inventory/consumption";

type ConsumptionItem = {
  id: string;
  stockItemId: string;
  quantity: number;
  pieceQty: number;
  remark: string | null;
};

type Consumption = {
  id: string;
  mcNo: string;
  date: string;
  workOrderNo: string;
  issuedById: string;
  remark: string | null;
  status: "Draft" | "Submitted" | "Void";
  items: ConsumptionItem[];
};

type StockOption = {
  id: string;
  label: string;
  uomName: string;
  unitCost: number;
  onHand: number;
  pieceUom: string;
  onHandPieces: number;
};

type Lookups = {
  stockItems: StockOption[];
  workOrders: { workOrderNo: string; customerName: string; jobDescription: string }[];
  employees: { id: string; label: string }[];
};

/** A form line. `stockItemId` empty means the row is a not-yet-filled placeholder. */
type FormLine = { stockItemId: string; pieceQty: string; quantity: string; remark: string };

const blankLine = (): FormLine => ({ stockItemId: "", pieceQty: "", quantity: "", remark: "" });

const STATUS_TONE: Record<Consumption["status"], Tone> = { Draft: "slate", Submitted: "emerald", Void: "rose" };

const money = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export default function ConsumptionFormPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";
  // New documents: prefix | editable sequence | suffix (see Admin → Document Numbering).
  const docNo = useNextDocumentNo("MATERIAL_CONSUMPTION", null, isNew);

  const { data: session } = useSession();
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const allowed = isNew ? canCreate(permissions, MODULE, role) : canEdit(permissions, MODULE, role);

  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [existing, setExisting] = useState<Consumption | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [workOrderNo, setWorkOrderNo] = useState("");
  const [issuedById, setIssuedById] = useState("");
  const [remark, setRemark] = useState("");
  const [lines, setLines] = useState<FormLine[]>([blankLine()]);

  useEffect(() => {
    (async () => {
      try {
        const lookupRes = await fetch(`${API}/lookups`);
        if (!lookupRes.ok) throw new Error("Failed to load pickers");
        setLookups(await lookupRes.json());

        if (!isNew) {
          const res = await fetch(`${API}/${id}`);
          const doc = await res.json();
          if (!res.ok) throw new Error(doc.error || "Failed to load consumption");

          setExisting(doc);
          setDate(doc.date.slice(0, 10));
          setWorkOrderNo(doc.workOrderNo);
          setIssuedById(doc.issuedById);
          setRemark(doc.remark ?? "");
          setLines(
            doc.items.length > 0
              ? doc.items.map((i: ConsumptionItem) => ({
                  stockItemId: i.stockItemId,
                  quantity: String(i.quantity),
                  pieceQty: i.pieceQty ? String(i.pieceQty) : "",
                  remark: i.remark ?? "",
                }))
              : [blankLine()],
          );
        }
      } catch (e: unknown) {
        setError(errMsg(e, "Failed to load"));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew]);

  const isSubmitted = existing?.status === "Submitted";
  const isVoid = existing?.status === "Void";

  const stockById = useMemo(
    () => new Map((lookups?.stockItems ?? []).map((s) => [s.id, s])),
    [lookups],
  );

  /**
   * A submitted document's own lines are already subtracted from the on-hand the
   * lookups report, so editing one would see the stock it is itself holding as
   * gone. Credit those lines back — the same correction the server makes.
   */
  const credited = useMemo(() => {
    const map = new Map<string, { qty: number; pcs: number }>();
    if (existing?.status === "Submitted") {
      for (const item of existing.items) {
        const prev = map.get(item.stockItemId) ?? { qty: 0, pcs: 0 };
        map.set(item.stockItemId, { qty: prev.qty + item.quantity, pcs: prev.pcs + (item.pieceQty || 0) });
      }
    }
    return map;
  }, [existing]);

  /** On hand as this document sees it; null when the stock item is not loaded. */
  function availableFor(stockItemId: string): number | null {
    const stock = stockById.get(stockItemId);
    if (!stock) return null;
    return stock.onHand + (credited.get(stockItemId)?.qty ?? 0);
  }

  /** On-hand pieces as this document sees it; null when the stock item is not loaded. */
  function availablePiecesFor(stockItemId: string): number | null {
    const stock = stockById.get(stockItemId);
    if (!stock) return null;
    return stock.onHandPieces + (credited.get(stockItemId)?.pcs ?? 0);
  }

  function isOverIssued(l: FormLine): boolean {
    const available = availableFor(l.stockItemId);
    if (available !== null && Number(l.quantity) > available) return true;
    const pieces = availablePiecesFor(l.stockItemId);
    return pieces !== null && Number(l.pieceQty) > 0 && Number(l.pieceQty) > pieces;
  }

  const filled = lines.filter((l) => l.stockItemId);
  const total = filled.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (stockById.get(l.stockItemId)?.unitCost ?? 0),
    0,
  );

  /**
   * Client-side mirror of the server's over-issue check. The server is still
   * authoritative — this only spares the user a round trip.
   */
  const overIssued = filled.filter(isOverIssued);

  const duplicated = filled.length !== new Set(filled.map((l) => l.stockItemId)).size;

  function setLine(index: number, patch: Partial<FormLine>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  async function save(submit: boolean) {
    if (!workOrderNo) return toast.error("Work Order is required");
    if (!issuedById) return toast.error("Issued By is required");
    if (filled.length === 0) return toast.error("Add at least one item");
    if (duplicated) return toast.error("The same item appears on more than one line");
    if (filled.some((l) => !(Number(l.quantity) > 0)))
      return toast.error("Every line needs a quantity greater than zero");
    if (filled.some((l) => Number(l.pieceQty) < 0)) return toast.error("Pieces cannot be negative");
    // A submitted document is holding stock whether or not this save "submits",
    // so its lines are held to the same limit.
    if ((submit || isSubmitted) && overIssued.length > 0)
      return toast.error("Some lines issue more than the stock on hand");

    const resolved = isNew ? docNo.resolve() : {};
    if (resolved.error) return toast.error(resolved.error);

    setSaving(true);
    try {
      const payload = {
        docSequence: resolved.docSequence,
        date,
        workOrderNo,
        issuedById,
        remark,
        items: filled.map((l, i) => ({
          stockItemId: l.stockItemId,
          quantity: Number(l.quantity),
          pieceQty: Number(l.pieceQty) || 0,
          remark: l.remark || null,
          sortOrder: i,
        })),
        ...(isNew ? { submit } : {}),
      };

      const res = await fetch(isNew ? API : `${API}/${id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to save");

      // Submitting from the edit form is a save followed by an explicit
      // transition — but only for a Draft. A document that is already Submitted
      // has nothing to transition to; the save alone has moved its stock.
      if (!isNew && submit && !isSubmitted) {
        const sres = await fetch(`${API}/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit" }),
        });
        const sbody = await sres.json();
        if (!sres.ok) throw new Error(sbody.error || "Saved, but failed to submit");
      }

      toast.success(
        isSubmitted
          ? `${existing!.mcNo} updated — stock on hand adjusted`
          : submit
            ? "Consumption submitted"
            : "Draft saved",
      );
      router.push(LIST);
      router.refresh();
    } catch (e: unknown) {
      toast.error(errMsg(e, "Failed to save"));
      setSaving(false);
    }
  }

  const selectedWo = lookups?.workOrders.find((w) => w.workOrderNo === workOrderNo);
  const title = isNew ? "New Material Consumption" : `Edit ${existing?.mcNo ?? ""}`;

  if (loading) return <LoadingBlock label="Loading consumption..." />;

  if (error || !lookups || !allowed) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <PageHeader title={title} crumb={existing?.mcNo ?? (isNew ? "New" : "Edit")} />
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {error || !lookups ? (
            <ErrorBlock message={error || "Failed to load"} />
          ) : (
            <p className="px-4 py-6 text-[13px] text-slate-600">
              You do not have permission to {isNew ? "create" : "edit"} a material consumption.
            </p>
          )}
        </div>
      </div>
    );
  }

  const note = isVoid
    ? { tone: "border-rose-200 bg-rose-50 text-rose-700", text: "This consumption is void and read-only. Raise a new one instead." }
    : isSubmitted
      ? { tone: "border-amber-200 bg-amber-50 text-amber-800", text: "This document has already issued stock. Saving re-issues these lines and adjusts stock on hand immediately." }
      : { tone: "border-sky-200 bg-sky-50 text-sky-800", text: "Issue stock to a work order. A draft holds no stock until it is submitted." };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title={title}
        crumb={existing?.mcNo ?? "New"}
        badge={existing && <StatusBadge status={existing.status} tone={STATUS_TONE[existing.status] ?? "slate"} />}
      />

      <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${note.tone}`}>
        <Info size={14} className="mt-px shrink-0" />
        <p>{note.text}</p>
      </div>

      <fieldset disabled={isVoid} className="space-y-4 disabled:opacity-60">
        <Card icon={ClipboardList} tone="rose" title="Issue details" description="Which work order the material goes to, and who issued it">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {isNew && (
              <Field label="MC No" required>
                <DocumentNoField docNo={docNo} label="Material consumption number" fallback={<input type="text" value="Assigned on save" disabled className={`${inputClass} italic`} />} />
              </Field>
            )}
            <Field label="Date" required htmlFor="mc-date">
              <input id="mc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Work Order" required help={selectedWo?.jobDescription ? `Job: ${selectedWo.jobDescription}` : undefined}>
              <SearchableSelect value={workOrderNo} onChange={(e) => setWorkOrderNo(e.target.value)} className={`${selectTriggerClass} w-full`}>
                <option value="">Select a work order…</option>
                {lookups.workOrders.map((w) => (
                  <option key={w.workOrderNo} value={w.workOrderNo}>
                    {w.workOrderNo}
                    {w.customerName ? ` — ${w.customerName}` : ""}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="Issued By" required>
              <SearchableSelect value={issuedById} onChange={(e) => setIssuedById(e.target.value)} className={`${selectTriggerClass} w-full`}>
                <option value="">Select an employee…</option>
                {lookups.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="Remark" htmlFor="mc-remark" className="md:col-span-3">
              <input id="mc-remark" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Optional note about this issue" className={inputClass} />
            </Field>
          </div>
        </Card>

        <Card
          icon={PackageMinus}
          tone="indigo"
          title="Items"
          description={`${filled.length} item${filled.length === 1 ? "" : "s"} · on hand is checked before submitting`}
          bodyClassName=""
          actions={
            <button type="button" onClick={() => setLines((prev) => [...prev, blankLine()])} className={buttonClass("secondary", "sm")}>
              <Plus size={12} /> Add line
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="w-8 py-2 pl-4 pr-1 font-medium">#</th>
                  <th className="min-w-[260px] px-2 py-2 font-medium">Item</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">On Hand</th>
                  <th className="w-32 px-2 py-2 text-right font-medium">Pcs</th>
                  <th className="w-36 px-2 py-2 text-right font-medium">Qty (Weight)</th>
                  <th className="w-24 px-2 py-2 text-right font-medium">Unit Cost</th>
                  <th className="w-28 px-2 py-2 text-right font-medium">Amount</th>
                  <th className="min-w-[160px] px-2 py-2 font-medium">Remark</th>
                  <th className="w-10 py-2 pl-1 pr-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, index) => {
                  const stock = stockById.get(line.stockItemId);
                  const available = availableFor(line.stockItemId);
                  const availablePieces = availablePiecesFor(line.stockItemId);
                  const qty = Number(line.quantity) || 0;
                  const pieceQty = Number(line.pieceQty) || 0;
                  const overQty = available !== null && qty > available;
                  const overPieces = availablePieces !== null && pieceQty > 0 && pieceQty > availablePieces;
                  const over = overQty || overPieces;
                  return (
                    <tr key={index} className={`align-top ${over ? "bg-rose-50/40 shadow-[inset_3px_0_0_0_rgb(244_63_94)]" : ""}`}>
                      <td className="py-2 pl-4 pr-1 pt-3.5 text-[11px] tabular-nums text-slate-400">{index + 1}</td>
                      <td className="px-2 py-2">
                        <SearchableSelect
                          value={line.stockItemId}
                          onChange={(e) => setLine(index, { stockItemId: e.target.value })}
                          className={`${selectTriggerSmClass} w-full`}
                        >
                          <option value="">Select an item…</option>
                          {lookups.stockItems.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </SearchableSelect>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 pt-2 text-right tabular-nums">
                        {stock && availablePieces !== null && available !== null ? (
                          <div className="leading-tight">
                            <p className={availablePieces <= 0 ? "font-medium text-rose-600" : "text-slate-700"}>
                              {availablePieces.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                              <span className="ml-1 text-[10px] uppercase text-slate-400">{stock.pieceUom}</span>
                            </p>
                            <p className={`text-[11px] ${available <= 0 ? "font-medium text-rose-600" : "text-slate-400"}`}>
                              {money(available)}
                              {stock.uomName && <span className="ml-1 text-[10px] uppercase">{stock.uomName}</span>}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={line.pieceQty}
                            onChange={(e) => setLine(index, { pieceQty: e.target.value })}
                            aria-label={`Pieces for line ${index + 1}`}
                            className={`${inputSmClass} text-right tabular-nums ${stock?.pieceUom ? "pr-10" : ""} ${overPieces ? "border-rose-400 bg-rose-50" : ""}`}
                          />
                          {stock?.pieceUom && (
                            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] uppercase text-slate-400">{stock.pieceUom}</span>
                          )}
                        </div>
                        {overPieces && <p className="mt-0.5 text-right text-[10px] font-medium text-rose-600">Exceeds on hand</p>}
                      </td>
                      <td className="px-2 py-2">
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={line.quantity}
                            onChange={(e) => setLine(index, { quantity: e.target.value })}
                            aria-label={`Quantity for line ${index + 1}`}
                            className={`${inputSmClass} text-right tabular-nums ${stock?.uomName ? "pr-10" : ""} ${overQty ? "border-rose-400 bg-rose-50" : ""}`}
                          />
                          {stock?.uomName && (
                            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] uppercase text-slate-400">{stock.uomName}</span>
                          )}
                        </div>
                        {overQty && <p className="mt-0.5 text-right text-[10px] font-medium text-rose-600">Exceeds on hand</p>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 pt-3 text-right tabular-nums text-slate-600">{stock ? stock.unitCost.toFixed(4) : "—"}</td>
                      <td className="whitespace-nowrap px-2 py-2 pt-3 text-right font-medium tabular-nums text-slate-900">{stock ? money(qty * stock.unitCost) : "—"}</td>
                      <td className="px-2 py-2">
                        <input
                          value={line.remark}
                          onChange={(e) => setLine(index, { remark: e.target.value })}
                          aria-label={`Remark for line ${index + 1}`}
                          className={inputSmClass}
                        />
                      </td>
                      <td className="py-2 pl-1 pr-4 pt-2.5">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => (prev.length === 1 ? [blankLine()] : prev.filter((_, i) => i !== index)))}
                          title="Remove line"
                          aria-label={`Remove line ${index + 1}`}
                          className={iconButtonDangerClass}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/70">
                  <td colSpan={6} className="py-2 pl-4 pr-2 text-right text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Total cost (INR)
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-sm font-semibold tabular-nums text-slate-900">{money(total)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {overIssued.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle size={14} className="mt-px shrink-0" />
            <div>
              <p className="font-semibold">Not enough stock on hand</p>
              <p className="text-rose-600">
                {overIssued
                  .map((l) => stockById.get(l.stockItemId)?.label)
                  .filter(Boolean)
                  .join("; ")}
              </p>
              {!isSubmitted && <p className="mt-0.5 text-rose-500">You can still save this as a draft. A draft does not move stock.</p>}
            </div>
          </div>
        )}
      </fieldset>

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
        <p className="text-xs text-slate-500">
          <span className="tabular-nums">{filled.length}</span> item{filled.length === 1 ? "" : "s"} · Total{" "}
          <span className="font-semibold tabular-nums text-slate-900">{money(total)}</span> <span className="text-slate-400">INR</span>
        </p>
        <div className="flex items-center gap-2">
          <Link href={LIST} className={buttonClass("ghost", "md")}>
            Cancel
          </Link>
          {!isSubmitted && !isVoid && (
            <button type="button" onClick={() => save(false)} disabled={saving} className={buttonClass("secondary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save Draft
            </button>
          )}
          {!isVoid && (
            <button
              type="button"
              onClick={() => save(true)}
              disabled={saving || overIssued.length > 0}
              title={overIssued.length > 0 ? "Some lines issue more than the stock on hand" : undefined}
              className={buttonClass("primary", "md")}
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : isSubmitted ? <Save size={14} /> : <Check size={14} />}
              {isSubmitted ? "Save Changes" : "Submit & Issue"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PageHeader({ title, crumb, badge }: { title: string; crumb: string; badge?: React.ReactNode }) {
  return (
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
          <Link href={LIST} className="hover:text-slate-600">Material Consumption</Link>
          <span>/</span>
          <span className="text-slate-500">{crumb}</span>
        </nav>
        <div className="flex items-center gap-2">
          <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
          {badge}
        </div>
      </div>
    </div>
  );
}
