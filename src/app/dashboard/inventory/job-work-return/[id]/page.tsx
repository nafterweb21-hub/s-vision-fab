"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { AlertCircle, Check, ClipboardList, Info, ListPlus, Loader2, PackageCheck, Plus, Printer, Save, Trash2 } from "lucide-react";
import { canCreate, canEdit, canExport, canView } from "@/lib/access";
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
  readOnlyClass,
  selectTriggerClass,
  selectTriggerSmClass,
  type Tone,
  useNextDocumentNo,
} from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";

const MODULE = "JOB_WORK_RETURN";
const API = "/api/inventory/job-work-return";
const LIST = "/dashboard/inventory/job-work-return";
const PRINT = "/print/job-work-return";

type ReturnItem = {
  id: string;
  inwardItemId: string;
  jwiNo: string;
  partNo: string | null;
  description: string;
  uomName: string;
  quantity: number;
  returnType: string;
  remark: string | null;
};

type JobWorkReturn = {
  id: string;
  jwrNo: string;
  date: string;
  customerId: string;
  customerName: string;
  deliveryOrderNo: string | null;
  vehicleNo: string | null;
  issuedById: string;
  remark: string | null;
  status: "Draft" | "Submitted" | "Void";
  items: ReturnItem[];
};

type InwardLine = {
  id: string;
  inwardId: string;
  jwiNo: string;
  date: string;
  customerId: string;
  customerName: string;
  workOrderNo: string | null;
  customerDcNo: string | null;
  partNo: string | null;
  description: string;
  uomName: string;
  quantity: number;
  returnedQty: number;
  balanceQty: number;
};

type Lookups = {
  customers: { id: string; label: string }[];
  inwardLines: InwardLine[];
  employees: { id: string; label: string }[];
  returnTypes: string[];
};

/** What the form knows about an inward line; `balance` is null when it is no longer pending. */
type LineInfo = {
  customerId: string;
  jwiNo: string;
  partNo: string | null;
  description: string;
  uomName: string;
  workOrderNo: string | null;
  customerDcNo: string | null;
  balance: number | null;
};

/** A form line. `inwardItemId` empty means the row is a not-yet-filled placeholder. */
type FormLine = { inwardItemId: string; quantity: string; returnType: string; remark: string };

const DEFAULT_TYPE = "Processed";
const blankLine = (): FormLine => ({ inwardItemId: "", quantity: "", returnType: DEFAULT_TYPE, remark: "" });

const STATUS_TONE: Record<JobWorkReturn["status"], Tone> = { Draft: "slate", Submitted: "emerald", Void: "rose" };

const qtyFmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const lineLabel = (l: { jwiNo: string; partNo: string | null; description: string }) =>
  `${l.jwiNo} · ${l.partNo ? `${l.partNo} — ` : ""}${l.description}`;

export default function JobWorkReturnFormPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";
  // New documents: prefix | editable sequence | suffix (see Admin → Document Numbering).
  const docNo = useNextDocumentNo("JOB_WORK_RETURN", null, isNew);

  const { data: session } = useSession();
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const allowed = isNew ? canCreate(permissions, MODULE, role) : canView(permissions, MODULE, role);
  const allowEdit = isNew ? canCreate(permissions, MODULE, role) : canEdit(permissions, MODULE, role);
  const allowPrint = canExport(permissions, MODULE, role);

  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [existing, setExisting] = useState<JobWorkReturn | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [customerId, setCustomerId] = useState("");
  const [issuedById, setIssuedById] = useState("");
  const [deliveryOrderNo, setDeliveryOrderNo] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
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
          if (!res.ok) throw new Error(doc.error || "Failed to load job work return");

          setExisting(doc);
          setDate(doc.date.slice(0, 10));
          setCustomerId(doc.customerId);
          setIssuedById(doc.issuedById);
          setDeliveryOrderNo(doc.deliveryOrderNo ?? "");
          setVehicleNo(doc.vehicleNo ?? "");
          setRemark(doc.remark ?? "");
          setLines(
            doc.items.length > 0
              ? doc.items.map((i: ReturnItem) => ({
                  inwardItemId: i.inwardItemId,
                  quantity: String(i.quantity),
                  returnType: i.returnType,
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

  const isDraft = isNew || existing?.status === "Draft";
  const readOnly = !isDraft || !allowEdit;

  /**
   * Pending lines come from the lookups. A Draft's own lines may have been fully
   * returned since it was saved and so dropped out of the lookups — fall back to
   * the document's item data so they still display (and can be removed).
   */
  const infoById = useMemo(() => {
    const map = new Map<string, LineInfo>();
    for (const item of existing?.items ?? []) {
      map.set(item.inwardItemId, {
        customerId: existing!.customerId,
        jwiNo: item.jwiNo,
        partNo: item.partNo,
        description: item.description,
        uomName: item.uomName,
        workOrderNo: null,
        customerDcNo: null,
        balance: null,
      });
    }
    for (const l of lookups?.inwardLines ?? []) {
      map.set(l.id, {
        customerId: l.customerId,
        jwiNo: l.jwiNo,
        partNo: l.partNo,
        description: l.description,
        uomName: l.uomName,
        workOrderNo: l.workOrderNo,
        customerDcNo: l.customerDcNo,
        balance: l.balanceQty,
      });
    }
    return map;
  }, [lookups, existing]);

  const customerOptions = useMemo(() => {
    const list = [...(lookups?.customers ?? [])];
    if (existing && !list.some((c) => c.id === existing.customerId)) {
      list.push({ id: existing.customerId, label: existing.customerName });
      list.sort((a, b) => a.label.localeCompare(b.label));
    }
    return list;
  }, [lookups, existing]);

  const pendingForCustomer = useMemo(
    () => (lookups?.inwardLines ?? []).filter((l) => l.customerId === customerId),
    [lookups, customerId],
  );

  const returnTypes = lookups?.returnTypes?.length ? lookups.returnTypes : [DEFAULT_TYPE];

  const filled = lines.filter((l) => l.inwardItemId);
  const totalQty = filled.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);

  /** Σ qty per inward line — the same inward line may appear once per return type. */
  const usedByInward = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lines) {
      if (!l.inwardItemId) continue;
      map.set(l.inwardItemId, (map.get(l.inwardItemId) ?? 0) + (Number(l.quantity) || 0));
    }
    return map;
  }, [lines]);

  /**
   * Client-side mirror of the server's over-return check; the server is still
   * authoritative. A line no longer pending has nothing left to return.
   */
  const overInward = useMemo(() => {
    const set = new Set<string>();
    for (const [inwardItemId, used] of usedByInward) {
      const balance = infoById.get(inwardItemId)?.balance ?? 0;
      if (used > balance + 1e-9) set.add(inwardItemId);
    }
    return set;
  }, [usedByInward, infoById]);

  function setLine(index: number, patch: Partial<FormLine>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  function changeCustomer(next: string) {
    setCustomerId(next);
    setLines((prev) => {
      const kept = prev.filter((l) => !l.inwardItemId || infoById.get(l.inwardItemId)?.customerId === next);
      return kept.length > 0 ? kept : [blankLine()];
    });
  }

  function addAllPending() {
    if (!customerId) return toast.error("Select a customer first");
    const present = new Set(lines.map((l) => l.inwardItemId).filter(Boolean));
    const toAdd = pendingForCustomer.filter((l) => !present.has(l.id));
    if (toAdd.length === 0) return toast("Every pending line is already on this return");
    setLines((prev) => [
      ...prev.filter((l) => l.inwardItemId),
      ...toAdd.map((l) => ({ inwardItemId: l.id, quantity: String(l.balanceQty), returnType: DEFAULT_TYPE, remark: "" })),
    ]);
  }

  async function save(submit: boolean) {
    if (!customerId) return toast.error("Customer is required");
    if (!issuedById) return toast.error("Issued By is required");
    if (filled.length === 0) return toast.error("Add at least one item");
    if (filled.some((l) => !(Number(l.quantity) > 0)))
      return toast.error("Every line needs a quantity greater than zero");
    if (submit && overInward.size > 0) return toast.error("Some lines return more than the pending balance");

    const resolved = isNew ? docNo.resolve() : {};
    if (resolved.error) return toast.error(resolved.error);

    setSaving(true);
    try {
      const payload = {
        docSequence: resolved.docSequence,
        date,
        customerId,
        issuedById,
        deliveryOrderNo: deliveryOrderNo || null,
        vehicleNo: vehicleNo || null,
        remark,
        items: filled.map((l, i) => ({
          inwardItemId: l.inwardItemId,
          quantity: Number(l.quantity),
          returnType: l.returnType,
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

      // Submitting an existing Draft is a save followed by an explicit transition.
      if (!isNew && submit) {
        const sres = await fetch(`${API}/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit" }),
        });
        const sbody = await sres.json();
        if (!sres.ok) throw new Error(sbody.error || "Saved, but failed to submit");
      }

      toast.success(submit ? "Job work return submitted" : "Draft saved");
      router.push(LIST);
      router.refresh();
    } catch (e: unknown) {
      toast.error(errMsg(e, "Failed to save"));
      setSaving(false);
    }
  }

  const title = isNew ? "New Job Work Return" : readOnly ? (existing?.jwrNo ?? "") : `Edit ${existing?.jwrNo ?? ""}`;

  if (loading) return <LoadingBlock label="Loading job work return..." />;

  if (error || !lookups || !allowed) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <PageHeader title={title} crumb={existing?.jwrNo ?? (isNew ? "New" : "Edit")} />
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {error || !lookups ? (
            <ErrorBlock message={error || "Failed to load"} />
          ) : (
            <p className="px-4 py-6 text-[13px] text-slate-600">
              You do not have permission to {isNew ? "create" : "view"} a job work return.
            </p>
          )}
        </div>
      </div>
    );
  }

  const note =
    existing?.status === "Void"
      ? { tone: "border-rose-200 bg-rose-50 text-rose-700", text: "This return is void and read-only. Its quantity is back in the customer's pending balance." }
      : existing?.status === "Submitted"
        ? { tone: "border-amber-200 bg-amber-50 text-amber-800", text: "This return has been submitted and is read-only. To correct it, void it and raise a new one." }
        : readOnly
          ? { tone: "border-slate-200 bg-slate-50 text-slate-700", text: "You can view this draft but do not have permission to edit it." }
          : { tone: "border-sky-200 bg-sky-50 text-sky-800", text: "Return customer material against its job work inward. A draft holds nothing until it is submitted." };

  const printHref = existing ? `${PRINT}/${existing.id}` : "";

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <PageHeader
        title={title}
        crumb={existing?.jwrNo ?? "New"}
        badge={existing && <StatusBadge status={existing.status} tone={STATUS_TONE[existing.status] ?? "slate"} />}
      />

      <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${note.tone}`}>
        <Info size={14} className="mt-px shrink-0" />
        <p>{note.text}</p>
      </div>

      <fieldset disabled={readOnly} className="space-y-4 disabled:opacity-60">
        <Card icon={ClipboardList} tone="sky" title="Return details" description="Whose material is going back, and how it leaves">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Field label="Return No" required={isNew}>
              <DocumentNoField
                docNo={docNo}
                label="Return number"
                fallback={
                  <input
                    type="text"
                    value={existing?.jwrNo ?? "Assigned on save"}
                    readOnly
                    disabled
                    className={`${readOnlyClass} font-mono`}
                  />
                }
              />
            </Field>
            <Field label="Date" required htmlFor="jwr-date">
              <input id="jwr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Customer" required help={customerOptions.length === 0 ? "No customer has material pending return" : undefined}>
              <SearchableSelect
                value={customerId}
                onChange={(e) => changeCustomer(e.target.value)}
                disabled={readOnly}
                className={`${selectTriggerClass} w-full`}
              >
                <option value="">Select a customer…</option>
                {customerOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="Issued By" required>
              <SearchableSelect
                value={issuedById}
                onChange={(e) => setIssuedById(e.target.value)}
                disabled={readOnly}
                className={`${selectTriggerClass} w-full`}
              >
                <option value="">Select an employee…</option>
                {lookups.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="DO No" htmlFor="jwr-do" help="The delivery order the processed goods went out on (optional)">
              <input id="jwr-do" value={deliveryOrderNo} onChange={(e) => setDeliveryOrderNo(e.target.value)} placeholder="e.g. DO number" className={inputClass} />
            </Field>
            <Field label="Vehicle No" htmlFor="jwr-vehicle">
              <input id="jwr-vehicle" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="Optional" className={inputClass} />
            </Field>
            <Field label="Remark" htmlFor="jwr-remark">
              <input id="jwr-remark" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Optional note about this return" className={inputClass} />
            </Field>
          </div>
        </Card>

        <Card
          icon={PackageCheck}
          tone="indigo"
          title="Items"
          description={`${filled.length} line${filled.length === 1 ? "" : "s"} · pending balance is checked before submitting`}
          bodyClassName=""
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={addAllPending}
                disabled={!customerId || pendingForCustomer.length === 0}
                title={!customerId ? "Select a customer first" : undefined}
                className={buttonClass("secondary", "sm")}
              >
                <ListPlus size={12} /> Add all pending for customer
              </button>
              <button type="button" onClick={() => setLines((prev) => [...prev, blankLine()])} className={buttonClass("secondary", "sm")}>
                <Plus size={12} /> Add line
              </button>
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="w-8 py-2 pl-4 pr-1 font-medium">#</th>
                  <th className="min-w-[300px] px-2 py-2 font-medium">Inward line</th>
                  <th className="w-24 px-2 py-2 text-right font-medium">Pending</th>
                  <th className="w-36 px-2 py-2 text-right font-medium">Qty</th>
                  <th className="w-36 px-2 py-2 font-medium">Return Type</th>
                  <th className="min-w-[160px] px-2 py-2 font-medium">Remark</th>
                  <th className="w-10 py-2 pl-1 pr-4" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((line, index) => {
                  const info = line.inwardItemId ? infoById.get(line.inwardItemId) : undefined;
                  const over = !!line.inwardItemId && overInward.has(line.inwardItemId);
                  const shared = line.inwardItemId ? lines.filter((l) => l.inwardItemId === line.inwardItemId).length > 1 : false;
                  // The current selection may no longer be pending — keep it selectable so it still shows.
                  const selectedMissing = !!line.inwardItemId && !pendingForCustomer.some((l) => l.id === line.inwardItemId);
                  const helper = info
                    ? [
                        `JWI ${info.jwiNo}`,
                        info.workOrderNo ? `WO ${info.workOrderNo}` : null,
                        info.customerDcNo ? `Cust. DC ${info.customerDcNo}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : "";
                  return (
                    <tr key={index} className={`align-top ${over ? "bg-rose-50/40 shadow-[inset_3px_0_0_0_rgb(244_63_94)]" : ""}`}>
                      <td className="py-2 pl-4 pr-1 pt-3.5 text-[11px] tabular-nums text-slate-400">{index + 1}</td>
                      <td className="px-2 py-2">
                        <SearchableSelect
                          value={line.inwardItemId}
                          onChange={(e) => setLine(index, { inwardItemId: e.target.value })}
                          disabled={readOnly}
                          className={`${selectTriggerSmClass} w-full`}
                        >
                          <option value="">{customerId ? "Select an inward line…" : "Select a customer first…"}</option>
                          {selectedMissing && info && (
                            <option value={line.inwardItemId}>{`${lineLabel(info)} (no longer pending)`}</option>
                          )}
                          {pendingForCustomer.map((l) => (
                            <option key={l.id} value={l.id}>
                              {`${lineLabel(l)} (pending ${qtyFmt(l.balanceQty)} ${l.uomName})`}
                            </option>
                          ))}
                        </SearchableSelect>
                        {helper && <p className="mt-0.5 truncate text-[10px] text-slate-400" title={helper}>{helper}</p>}
                      </td>
                      <td className={`whitespace-nowrap px-2 py-2 pt-3 text-right tabular-nums ${info && (info.balance ?? 0) <= 0 ? "font-medium text-rose-600" : "text-slate-600"}`}>
                        {info?.balance != null ? qtyFmt(info.balance) : "—"}
                        {shared && info?.balance != null && (
                          <p className="text-[10px] font-normal text-slate-400">Σ {qtyFmt(usedByInward.get(line.inwardItemId) ?? 0)} on form</p>
                        )}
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
                            className={`${inputSmClass} text-right tabular-nums ${info?.uomName ? "pr-10" : ""} ${over ? "border-rose-400 bg-rose-50" : ""}`}
                          />
                          {info?.uomName && (
                            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] uppercase text-slate-400">{info.uomName}</span>
                          )}
                        </div>
                        {over && <p className="mt-0.5 text-right text-[10px] font-medium text-rose-600">Exceeds pending</p>}
                      </td>
                      <td className="px-2 py-2">
                        <select
                          value={line.returnType}
                          onChange={(e) => setLine(index, { returnType: e.target.value })}
                          aria-label={`Return type for line ${index + 1}`}
                          className={inputSmClass}
                        >
                          {returnTypes.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </td>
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
                  <td colSpan={3} className="py-2 pl-4 pr-2 text-right text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Total qty
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right text-sm font-semibold tabular-nums text-slate-900">{qtyFmt(totalQty)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex items-start gap-2 border-t border-slate-100 px-4 py-2 text-[11px] text-slate-500">
            <Info size={12} className="mt-px shrink-0" />
            <p>
              <span className="font-medium text-slate-600">Scrapped</span> closes the balance without material leaving — use for parts
              damaged/consumed in process, with customer agreement.
            </p>
          </div>
        </Card>

        {overInward.size > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            <AlertCircle size={14} className="mt-px shrink-0" />
            <div>
              <p className="font-semibold">Returning more than the pending balance</p>
              <p className="text-rose-600">
                {[...overInward]
                  .map((inwardItemId) => {
                    const info = infoById.get(inwardItemId);
                    if (!info) return null;
                    return `${lineLabel(info)} (pending ${info.balance ?? 0}, returning ${qtyFmt(usedByInward.get(inwardItemId) ?? 0)})`;
                  })
                  .filter(Boolean)
                  .join("; ")}
              </p>
              <p className="mt-0.5 text-rose-500">You can still save this as a draft. A draft does not reduce the pending balance.</p>
            </div>
          </div>
        )}
      </fieldset>

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
        <p className="text-xs text-slate-500">
          <span className="tabular-nums">{filled.length}</span> line{filled.length === 1 ? "" : "s"} · Total qty{" "}
          <span className="font-semibold tabular-nums text-slate-900">{qtyFmt(totalQty)}</span>
        </p>
        <div className="flex items-center gap-2">
          <Link href={LIST} className={buttonClass("ghost", "md")}>
            {readOnly ? "Back" : "Cancel"}
          </Link>
          {existing && existing.status !== "Draft" && allowPrint && (
            <a href={printHref} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md")}>
              <Printer size={14} /> Print
            </a>
          )}
          {!readOnly && (
            <>
              <button type="button" onClick={() => save(false)} disabled={saving} className={buttonClass("secondary", "md")}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save Draft
              </button>
              <button
                type="button"
                onClick={() => save(true)}
                disabled={saving || overInward.size > 0}
                title={overInward.size > 0 ? "Some lines return more than the pending balance" : undefined}
                className={buttonClass("primary", "md")}
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Submit &amp; Return
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PageHeader({ title, crumb, badge }: { title: string; crumb: string; badge?: React.ReactNode }) {
  return (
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
          <Link href={LIST} className="hover:text-slate-600">Job Work Return</Link>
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
