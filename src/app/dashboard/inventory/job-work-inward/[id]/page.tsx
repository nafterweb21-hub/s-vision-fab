"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import { Check, ClipboardList, Info, Loader2, PackagePlus, Plus, Printer, Save, Trash2 } from "lucide-react";
import { canCreate, canEdit, canView } from "@/lib/access";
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

const MODULE = "JOB_WORK_INWARD";
const API = "/api/inventory/job-work-inward";
const LIST = "/dashboard/inventory/job-work-inward";

type InwardItem = {
  id: string;
  partNo: string | null;
  description: string;
  uomId: string;
  uomName: string;
  quantity: number;
  processedQty: number;
  rejectedQty: number;
  unprocessedQty: number;
  scrappedQty: number;
  returnedQty: number;
  balanceQty: number;
  remark: string | null;
};

type Inward = {
  id: string;
  jwiNo: string;
  date: string;
  customerId: string;
  workOrderNo: string | null;
  customerDcNo: string | null;
  customerDcDate: string | null;
  vehicleNo: string | null;
  receivedById: string;
  remark: string | null;
  status: "Draft" | "Submitted" | "Void";
  items: InwardItem[];
};

type Lookups = {
  customers: { id: string; label: string; code: string }[];
  workOrders: { workOrderNo: string; customerId: string; jobDescription: string }[];
  employees: { id: string; label: string }[];
  uoms: { id: string; label: string }[];
};

type FormLine = { partNo: string; description: string; uomId: string; quantity: string; remark: string };

const blankLine = (uomId = ""): FormLine => ({ partNo: "", description: "", uomId, quantity: "", remark: "" });

const STATUS_TONE: Record<Inward["status"], Tone> = { Draft: "slate", Submitted: "emerald", Void: "rose" };

const qtyFmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 3 });
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export default function JobWorkInwardFormPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const isNew = id === "new";
  // New documents: prefix | editable sequence | suffix (see Admin → Document Numbering).
  const docNo = useNextDocumentNo("JOB_WORK_INWARD", null, isNew);

  const { data: session } = useSession();
  const role = session?.user?.role;
  const permissions = session?.user?.permissions;
  const mayEdit = isNew ? canCreate(permissions, MODULE, role) : canEdit(permissions, MODULE, role);
  const mayView = canView(permissions, MODULE, role);

  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [existing, setExisting] = useState<Inward | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [customerId, setCustomerId] = useState("");
  const [workOrderNo, setWorkOrderNo] = useState("");
  const [customerDcNo, setCustomerDcNo] = useState("");
  const [customerDcDate, setCustomerDcDate] = useState("");
  const [vehicleNo, setVehicleNo] = useState("");
  const [receivedById, setReceivedById] = useState("");
  const [remark, setRemark] = useState("");
  const [lines, setLines] = useState<FormLine[]>([blankLine()]);

  useEffect(() => {
    (async () => {
      try {
        const lookupRes = await fetch(`${API}/lookups`);
        if (!lookupRes.ok) throw new Error("Failed to load pickers");
        const lk: Lookups = await lookupRes.json();
        setLookups(lk);

        if (isNew) {
          // Most job work arrives counted in pieces; default the first line to it.
          const nos = lk.uoms.find((u) => /^(nos|pcs|pc|no)$/i.test(u.label));
          if (nos) setLines([blankLine(nos.id)]);
          return;
        }

        const res = await fetch(`${API}/${id}`);
        const doc = await res.json();
        if (!res.ok) throw new Error(doc.error || "Failed to load inward");

        setExisting(doc);
        setDate(doc.date.slice(0, 10));
        setCustomerId(doc.customerId);
        setWorkOrderNo(doc.workOrderNo ?? "");
        setCustomerDcNo(doc.customerDcNo ?? "");
        setCustomerDcDate(doc.customerDcDate ? doc.customerDcDate.slice(0, 10) : "");
        setVehicleNo(doc.vehicleNo ?? "");
        setReceivedById(doc.receivedById);
        setRemark(doc.remark ?? "");
        setLines(
          doc.items.length > 0
            ? doc.items.map((i: InwardItem) => ({
                partNo: i.partNo ?? "",
                description: i.description,
                uomId: i.uomId,
                quantity: String(i.quantity),
                remark: i.remark ?? "",
              }))
            : [blankLine()],
        );
      } catch (e: unknown) {
        setError(errMsg(e, "Failed to load"));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isNew]);

  const isDraftOrNew = isNew || existing?.status === "Draft";
  const readOnly = !isDraftOrNew || !mayEdit;

  const customerWorkOrders = useMemo(
    () => (lookups?.workOrders ?? []).filter((w) => w.customerId === customerId),
    [lookups, customerId],
  );

  const filled = lines.filter((l) => l.description.trim() || l.partNo.trim());
  const totalQty = filled.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);

  function setLine(index: number, patch: Partial<FormLine>) {
    setLines((prev) => prev.map((l, i) => (i === index ? { ...l, ...patch } : l)));
  }

  function changeCustomer(next: string) {
    setCustomerId(next);
    // A work order of another customer would be refused by the server.
    if (workOrderNo && !lookups?.workOrders.some((w) => w.workOrderNo === workOrderNo && w.customerId === next)) {
      setWorkOrderNo("");
    }
  }

  async function save(submit: boolean) {
    if (!customerId) return toast.error("Customer is required");
    if (!receivedById) return toast.error("Received By is required");
    if (filled.length === 0) return toast.error("Add at least one item");
    if (filled.some((l) => !l.description.trim())) return toast.error("Every line needs a description");
    if (filled.some((l) => !l.uomId)) return toast.error("Every line needs a UOM");
    if (filled.some((l) => !(Number(l.quantity) > 0))) return toast.error("Every line needs a quantity greater than zero");

    const resolved = isNew ? docNo.resolve() : {};
    if (resolved.error) return toast.error(resolved.error);

    setSaving(true);
    try {
      const payload = {
        docSequence: resolved.docSequence,
        date,
        customerId,
        workOrderNo: workOrderNo || null,
        customerDcNo,
        customerDcDate: customerDcDate || null,
        vehicleNo,
        receivedById,
        remark,
        items: filled.map((l, i) => ({
          partNo: l.partNo || null,
          description: l.description,
          uomId: l.uomId,
          quantity: Number(l.quantity),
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

      if (!isNew && submit) {
        const sres = await fetch(`${API}/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit" }),
        });
        const sbody = await sres.json();
        if (!sres.ok) throw new Error(sbody.error || "Saved, but failed to submit");
      }

      toast.success(submit ? `${body.jwiNo ?? "Inward"} submitted — material received` : "Draft saved");
      router.push(LIST);
      router.refresh();
    } catch (e: unknown) {
      toast.error(errMsg(e, "Failed to save"));
      setSaving(false);
    }
  }

  const selectedWo = lookups?.workOrders.find((w) => w.workOrderNo === workOrderNo);
  const title = isNew ? "New Job Work Inward" : existing?.status === "Draft" ? `Edit ${existing.jwiNo}` : existing?.jwiNo ?? "";

  if (loading) return <LoadingBlock label="Loading inward..." />;

  if (error || !lookups || !(mayEdit || (!isNew && mayView))) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <PageHeader title={title} crumb={existing?.jwiNo ?? (isNew ? "New" : "View")} />
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {error || !lookups ? (
            <ErrorBlock message={error || "Failed to load"} />
          ) : (
            <p className="px-4 py-6 text-[13px] text-slate-600">You do not have permission to {isNew ? "create" : "open"} a job work inward.</p>
          )}
        </div>
      </div>
    );
  }

  const note =
    existing?.status === "Void"
      ? { tone: "border-rose-200 bg-rose-50 text-rose-700", text: "This inward is void and read-only." }
      : existing?.status === "Submitted"
        ? {
            tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
            text: "Received. Lines are frozen — return material through Job Work Return. To correct a mistake, void this inward (after voiding its returns) and raise a new one.",
          }
        : {
            tone: "border-sky-200 bg-sky-50 text-sky-800",
            text: "Record customer-owned material received for job work. It is tracked separately from company stock and is never valued or issued to other jobs.",
          };

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader
          title={title}
          crumb={existing?.jwiNo ?? "New"}
          badge={existing && <StatusBadge status={existing.status} tone={STATUS_TONE[existing.status] ?? "slate"} />}
        />
        {existing && existing.status !== "Draft" && (
          <a href={`/print/job-work-inward/${existing.id}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", "md")}>
            <Printer size={14} /> Print
          </a>
        )}
      </div>

      <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${note.tone}`}>
        <Info size={14} className="mt-px shrink-0" />
        <p>{note.text}</p>
      </div>

      <fieldset disabled={readOnly} className="space-y-4">
        <Card icon={ClipboardList} tone="emerald" title="Receipt details" description="Who sent the material, against which document, and who received it">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Field label="Inward No" required={isNew}>
              <DocumentNoField
                docNo={docNo}
                label="Inward number"
                fallback={
                  <input
                    type="text"
                    value={existing?.jwiNo ?? "Assigned on save"}
                    readOnly
                    disabled
                    className={`${readOnlyClass} font-mono`}
                  />
                }
              />
            </Field>
            <Field label="Date" required htmlFor="jwi-date">
              <input id="jwi-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Customer" required>
              <SearchableSelect value={customerId} onChange={(e) => changeCustomer(e.target.value)} className={`${selectTriggerClass} w-full`}>
                <option value="">Select a customer…</option>
                {lookups.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field
              label="Work Order"
              help={selectedWo?.jobDescription ? `Job: ${selectedWo.jobDescription}` : customerId ? "Optional — link once the job is opened" : "Pick a customer first"}
            >
              <SearchableSelect value={workOrderNo} onChange={(e) => setWorkOrderNo(e.target.value)} className={`${selectTriggerClass} w-full`}>
                <option value="">No work order yet</option>
                {/* A Submitted inward may point at a work order that has since closed. */}
                {workOrderNo && !customerWorkOrders.some((w) => w.workOrderNo === workOrderNo) && <option value={workOrderNo}>{workOrderNo}</option>}
                {customerWorkOrders.map((w) => (
                  <option key={w.workOrderNo} value={w.workOrderNo}>
                    {w.workOrderNo}
                    {w.jobDescription ? ` — ${w.jobDescription}` : ""}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="Customer DC / Challan No" htmlFor="jwi-dc">
              <input id="jwi-dc" value={customerDcNo} onChange={(e) => setCustomerDcNo(e.target.value)} placeholder="As printed on the customer's challan" className={inputClass} />
            </Field>
            <Field label="Customer DC Date" htmlFor="jwi-dc-date">
              <input id="jwi-dc-date" type="date" value={customerDcDate} onChange={(e) => setCustomerDcDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Vehicle No" htmlFor="jwi-vehicle">
              <input id="jwi-vehicle" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Received By" required>
              <SearchableSelect value={receivedById} onChange={(e) => setReceivedById(e.target.value)} className={`${selectTriggerClass} w-full`}>
                <option value="">Select an employee…</option>
                {lookups.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </SearchableSelect>
            </Field>
            <Field label="Remark" htmlFor="jwi-remark" className="md:col-span-2">
              <input id="jwi-remark" value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="Optional note, e.g. inspection on arrival" className={inputClass} />
            </Field>
          </div>
        </Card>

        {readOnly && existing ? (
          <LedgerCard items={existing.items} />
        ) : (
          <Card
            icon={PackagePlus}
            tone="indigo"
            title="Material received"
            description={`${filled.length} item${filled.length === 1 ? "" : "s"} · customer parts are typed in, not picked from the material master`}
            bodyClassName=""
            actions={
              <button type="button" onClick={() => setLines((prev) => [...prev, blankLine(prev[prev.length - 1]?.uomId ?? "")])} className={buttonClass("secondary", "sm")}>
                <Plus size={12} /> Add line
              </button>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    <th className="w-8 py-2 pl-4 pr-1 font-medium">#</th>
                    <th className="w-40 px-2 py-2 font-medium">Part No</th>
                    <th className="min-w-[240px] px-2 py-2 font-medium">Description *</th>
                    <th className="w-32 px-2 py-2 text-right font-medium">Qty *</th>
                    <th className="w-32 px-2 py-2 font-medium">UOM *</th>
                    <th className="min-w-[180px] px-2 py-2 font-medium">Condition / Remark</th>
                    <th className="w-10 py-2 pl-1 pr-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lines.map((line, index) => (
                    <tr key={index} className="align-top">
                      <td className="py-2 pl-4 pr-1 pt-3.5 text-[11px] tabular-nums text-slate-400">{index + 1}</td>
                      <td className="px-2 py-2">
                        <input value={line.partNo} onChange={(e) => setLine(index, { partNo: e.target.value })} aria-label={`Part no for line ${index + 1}`} className={inputSmClass} />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={line.description}
                          onChange={(e) => setLine(index, { description: e.target.value })}
                          placeholder="e.g. MS bracket for powder coating"
                          aria-label={`Description for line ${index + 1}`}
                          className={inputSmClass}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.quantity}
                          onChange={(e) => setLine(index, { quantity: e.target.value })}
                          aria-label={`Quantity for line ${index + 1}`}
                          className={`${inputSmClass} text-right tabular-nums`}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <SearchableSelect value={line.uomId} onChange={(e) => setLine(index, { uomId: e.target.value })} className={`${selectTriggerSmClass} w-full`}>
                          <option value="">UOM…</option>
                          {lookups.uoms.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.label}
                            </option>
                          ))}
                        </SearchableSelect>
                      </td>
                      <td className="px-2 py-2">
                        <input
                          value={line.remark}
                          onChange={(e) => setLine(index, { remark: e.target.value })}
                          placeholder="e.g. 2 pcs rusted"
                          aria-label={`Remark for line ${index + 1}`}
                          className={inputSmClass}
                        />
                      </td>
                      <td className="py-2 pl-1 pr-4 pt-2.5">
                        <button
                          type="button"
                          onClick={() => setLines((prev) => (prev.length === 1 ? [blankLine(prev[0].uomId)] : prev.filter((_, i) => i !== index)))}
                          title="Remove line"
                          aria-label={`Remove line ${index + 1}`}
                          className={iconButtonDangerClass}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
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
          </Card>
        )}
      </fieldset>

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.08)] backdrop-blur">
        <p className="text-xs text-slate-500">
          <span className="tabular-nums">{filled.length}</span> item{filled.length === 1 ? "" : "s"} · Total qty{" "}
          <span className="font-semibold tabular-nums text-slate-900">{qtyFmt(totalQty)}</span>
        </p>
        <div className="flex items-center gap-2">
          <Link href={LIST} className={buttonClass("ghost", "md")}>
            {readOnly ? "Back" : "Cancel"}
          </Link>
          {!readOnly && (
            <>
              <button type="button" onClick={() => save(false)} disabled={saving} className={buttonClass("secondary", "md")}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Save Draft
              </button>
              <button type="button" onClick={() => save(true)} disabled={saving} className={buttonClass("primary", "md")}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Submit & Receive
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Read-only view of a submitted inward: what came in, what went back, what is still here. */
function LedgerCard({ items }: { items: InwardItem[] }) {
  const sum = (k: keyof InwardItem) => items.reduce((a, i) => a + (i[k] as number), 0);
  const cols: { key: keyof InwardItem; label: string; tone?: string }[] = [
    { key: "quantity", label: "Received" },
    { key: "processedQty", label: "Processed" },
    { key: "rejectedQty", label: "Rejected" },
    { key: "unprocessedQty", label: "Unprocessed" },
    { key: "scrappedQty", label: "Scrapped" },
    { key: "balanceQty", label: "Pending", tone: "font-semibold text-amber-700" },
  ];
  return (
    <Card icon={PackagePlus} tone="indigo" title="Material ledger" description="Received against returns (Submitted Job Work Returns only)" bodyClassName="">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              <th className="w-8 py-2 pl-4 pr-1 font-medium">#</th>
              <th className="min-w-[240px] px-2 py-2 font-medium">Item</th>
              <th className="px-2 py-2 font-medium">UOM</th>
              {cols.map((c) => (
                <th key={c.key} className="px-2 py-2 text-right font-medium">
                  {c.label}
                </th>
              ))}
              <th className="min-w-[160px] px-2 py-2 pr-4 font-medium">Remark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((i, index) => (
              <tr key={i.id} className="align-top">
                <td className="py-2 pl-4 pr-1 text-[11px] tabular-nums text-slate-400">{index + 1}</td>
                <td className="px-2 py-2">
                  {i.partNo && <p className="font-mono text-[11px] text-slate-500">{i.partNo}</p>}
                  <p className="text-slate-800">{i.description}</p>
                </td>
                <td className="px-2 py-2 text-slate-600">{i.uomName}</td>
                {cols.map((c) => (
                  <td key={c.key} className={`whitespace-nowrap px-2 py-2 text-right tabular-nums ${c.tone ?? "text-slate-700"}`}>
                    {qtyFmt(i[c.key] as number)}
                  </td>
                ))}
                <td className="px-2 py-2 pr-4 text-slate-500">{i.remark || "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50/70 text-[13px] font-semibold">
              <td colSpan={3} className="py-2 pl-4 pr-2 text-right text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Total
              </td>
              {cols.map((c) => (
                <td key={c.key} className={`whitespace-nowrap px-2 py-2 text-right tabular-nums ${c.tone ?? "text-slate-900"}`}>
                  {qtyFmt(sum(c.key))}
                </td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

function PageHeader({ title, crumb, badge }: { title: string; crumb: string; badge?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-sm shadow-emerald-500/20 sm:inline-flex">
        <PackagePlus size={18} />
      </span>
      <div className="min-w-0">
        <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
          <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
          <span>/</span>
          <Link href="/dashboard/inventory" className="hover:text-slate-600">Inventory</Link>
          <span>/</span>
          <Link href={LIST} className="hover:text-slate-600">Job Work Inward</Link>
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
