"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Cog, Cpu, Eye, Flame, Loader2, Lock, Paperclip, Pencil, Plus, Power, Save, SearchX, Upload, X } from "lucide-react";
import { Badge, Card, EmptyState, Field, Segmented, StatusBadge, buttonClass, inputClass, textareaClass } from "@/components/form-ui";
import { SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";

export type MachineRow = {
  id: string;
  machineCode: string;
  machineNo: string;
  brand: string;
  model: string;
  current: string | null;
  serialNo: string | null;
  machineType: string | null;
  operationType: string | null;
  remark: string | null;
  uploadUrl: string | null;
  machineCategory: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  /** Welding / machining parameter rows and CoCs that reference this machine. */
  usage: number;
};

const API = "/api/profiles/machine";
const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];
const CATEGORIES = ["All", "Welding Machine", "Machine"] as const;

type FormState = {
  machineCode: string;
  machineNo: string;
  brand: string;
  model: string;
  current: string;
  serialNo: string;
  machineType: string;
  operationType: string;
  remark: string;
  uploadUrl: string;
  machineCategory: string;
};

const EMPTY: FormState = {
  machineCode: "",
  machineNo: "",
  brand: "",
  model: "",
  current: "",
  serialNo: "",
  machineType: "",
  operationType: "",
  remark: "",
  uploadUrl: "",
  machineCategory: "Machine",
};

const REQUIRED: [keyof FormState, string][] = [
  ["machineCode", "Machine Code"],
  ["machineNo", "Machine No"],
  ["brand", "Brand"],
  ["model", "Model"],
];

const fileNameOf = (url: string) => (url.startsWith("data:") ? "Attached file" : decodeURIComponent(url.split("/").pop() || "Attached file"));

function Breadcrumb({ current }: { current?: string }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      <span className={current ? "" : "text-slate-500"}>Machine Profile</span>
      {current && (
        <>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      )}
    </nav>
  );
}

export default function MachineProfileClient({ machines }: { machines: MachineRow[] }) {
  const [editing, setEditing] = useState<MachineRow | "new" | null>(null);
  if (editing) return <MachineForm machine={editing === "new" ? undefined : editing} onDone={() => setEditing(null)} />;
  return <MachineList machines={machines} onNew={() => setEditing("new")} onEdit={setEditing} />;
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

function MachineList({ machines, onNew, onEdit }: { machines: MachineRow[]; onNew: () => void; onEdit: (m: MachineRow) => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const m of machines) {
      if (m.status === "Void") c.Void += 1;
      else {
        c.All += 1;
        if (m.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [machines]);

  const q = search.trim().toLowerCase();
  const visible = machines.filter((m) => {
    const inTab = tab === "All" ? m.status !== "Void" : tab === "Inactive" ? m.status !== "Active" && m.status !== "Void" : m.status === tab;
    if (!inTab || (category !== "All" && m.machineCategory !== category)) return false;
    return !q || [m.machineCode, m.machineNo, m.brand, m.model, m.serialNo].some((v) => (v ?? "").toLowerCase().includes(q));
  });
  const hasFilters = q !== "" || tab !== "All" || category !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
    setCategory("All");
  };

  const patch = async (m: MachineRow, body: Record<string, unknown>, done: string) => {
    setBusyId(m.id);
    try {
      const res = await fetch(API, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: m.id, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to change status.");
      toast.success(done);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to change status.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = async (m: MachineRow) => {
    const next = m.status === "Active" ? "Inactive" : "Active";
    if (next === "Inactive" && !(await customConfirm(`Deactivate ${m.machineCode}? It will no longer appear in Work Order, Terminal or CoC machine lists.`))) return;
    void patch(m, {}, `${m.machineCode} is now ${next}.`);
  };

  const voidMachine = async (m: MachineRow) => {
    const used = m.usage ? ` It is referenced by ${m.usage} parameter record${m.usage === 1 ? "" : "s"} / CoCs, which keep it.` : "";
    if (!(await customConfirm(`Void ${m.machineCode}? It can't be restored.${used}`))) return;
    void patch(m, { status: "Void" }, `${m.machineCode} voided.`);
  };

  const addButton = (
    <button type="button" onClick={onNew} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Machine
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Cpu size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Machine Profile</h1>
            <p className="text-xs text-slate-500">Welding machines and machining equipment. The category decides which parameter dropdowns a machine appears in.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => counts[t]}
        label={(t) => (t === "All" ? "All machines" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <SearchBar value={search} onChange={setSearch} placeholder="Search by code, machine no, brand, model or S/No..." refreshing={false} hasFilters={hasFilters} onClear={clearFilters} />
          </div>
          <div className="border-b border-slate-100 px-4 pb-2.5 sm:py-2.5 sm:pl-0">
            <Segmented
              value={category}
              onChange={setCategory}
              options={CATEGORIES.map((c) => ({ value: c, label: c === "All" ? "All" : c === "Machine" ? "Machining" : "Welding" }))}
              ariaLabel="Machine category"
            />
          </div>
        </div>

        {visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No machines match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Cpu} title="No machines yet." description="Add the welding machines and machining equipment used on the shop floor." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Machine</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Brand / Model</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Type</th>
                  <th className="hidden px-3 py-2 font-medium xl:table-cell">S/No · Current</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((m) => {
                  const voided = m.status === "Void";
                  const inactive = m.status !== "Active";
                  const welding = m.machineCategory === "Welding Machine";
                  return (
                    <tr key={m.id} className={`group transition-colors hover:bg-indigo-50/40 ${voided ? "opacity-60" : ""}`}>
                      <td className="py-2 pl-4 pr-3">
                        <StatusBadge status={m.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-3 py-2">
                        <p className={`font-mono text-[13px] font-semibold ${voided ? "text-slate-500 line-through" : "text-indigo-600"}`}>{m.machineCode}</p>
                        <p className="text-[11px] text-slate-400">No. {m.machineNo}</p>
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={welding ? "amber" : "sky"} icon={welding ? Flame : Cog}>
                          {welding ? "Welding" : "Machining"}
                        </Badge>
                      </td>
                      <td className="hidden px-3 py-2 md:table-cell">
                        <p className="text-slate-800">{m.brand}</p>
                        <p className="text-[11px] text-slate-400">{m.model}</p>
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-slate-600 lg:table-cell">
                        {[m.machineType, m.operationType].filter(Boolean).join(" · ") || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="hidden px-3 py-2 text-xs text-slate-600 xl:table-cell">
                        <span className="font-mono">{m.serialNo || "—"}</span>
                        {m.current && <span className="text-slate-400"> · {m.current}</span>}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5 lg:opacity-75 lg:group-hover:opacity-100">
                          {m.uploadUrl && (
                            <a href={m.uploadUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "sm")} title="Open attachment">
                              <Paperclip size={12} />
                            </a>
                          )}
                          {!voided && (
                            <>
                              <button type="button" onClick={() => onEdit(m)} className={buttonClass("secondary", "sm")}>
                                <Pencil size={12} /> <span className="hidden sm:inline">Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggle(m)}
                                disabled={busyId === m.id}
                                className={buttonClass(inactive ? "success" : "warn", "sm")}
                                title={inactive ? "Activate" : "Deactivate"}
                              >
                                <Power size={12} />
                              </button>
                              <button type="button" onClick={() => voidMachine(m)} disabled={busyId === m.id} className={buttonClass("danger", "sm")} title="Void">
                                <Ban size={12} />
                              </button>
                            </>
                          )}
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

      {machines.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{machines.length}</span> machines
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                */
/* ------------------------------------------------------------------ */

function MachineForm({ machine, onDone }: { machine?: MachineRow; onDone: () => void }) {
  const router = useRouter();
  const isEdit = !!machine;
  const [form, setForm] = useState<FormState>(
    machine
      ? {
          machineCode: machine.machineCode,
          machineNo: machine.machineNo,
          brand: machine.brand,
          model: machine.model,
          current: machine.current ?? "",
          serialNo: machine.serialNo ?? "",
          machineType: machine.machineType ?? "",
          operationType: machine.operationType ?? "",
          remark: machine.remark ?? "",
          uploadUrl: machine.uploadUrl ?? "",
          machineCategory: machine.machineCategory === "Welding Machine" ? "Welding Machine" : "Machine",
        }
      : EMPTY
  );
  const [missing, setMissing] = useState<Set<keyof FormState>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (missing.has(k)) setMissing((s) => new Set([...s].filter((x) => x !== k)));
  };
  const text = (k: keyof FormState, extra = "") => ({
    value: form[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value),
    className: `${inputClass} ${extra} ${missing.has(k) ? "border-rose-300 bg-rose-50/40" : ""}`,
  });
  const welding = form.machineCategory === "Welding Machine";

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!["application/pdf", "image/png", "image/jpeg", "image/gif"].includes(file.type)) return setError("Only PDF or image files can be attached.");
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error || "Upload failed.");
      set("uploadUrl", json.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty = REQUIRED.filter(([k]) => !form[k].trim());
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      return setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
    }

    const payload: Record<string, string | null> = {
      machineNo: form.machineNo.trim(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      current: form.current.trim() || null,
      serialNo: form.serialNo.trim() || null,
      // Machine Type / Operation Type describe machining equipment only.
      machineType: welding ? null : form.machineType || null,
      operationType: welding ? null : form.operationType || null,
      remark: form.remark.trim() || null,
      uploadUrl: form.uploadUrl || null,
      machineCategory: form.machineCategory,
    };
    if (isEdit) payload.id = machine!.id;
    else payload.machineCode = form.machineCode.trim();

    setSaving(true);
    try {
      const res = await fetch(API, { method: isEdit ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save machine.");
      toast.success(isEdit ? `${form.machineCode} updated.` : `${form.machineCode.trim()} created.`);
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save machine.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              {welding ? <Flame size={14} /> : <Cog size={14} />}
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} />
              </div>
              <button type="button" onClick={onDone} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Machine Profile
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate font-mono text-lg font-semibold leading-tight text-slate-900">{form.machineCode.trim() || "New Machine"}</h1>
                {isEdit ? <StatusBadge status={machine!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button type="button" onClick={onDone} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={saving || uploading} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Machine"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        <Card icon={Cpu} tone="indigo" title="Machine" description="Identification and category" className="xl:self-start">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Machine Category" required className="sm:col-span-2" help="Welding machines appear in welding parameters; machines in machining parameters.">
              <Segmented
                value={form.machineCategory}
                onChange={(v) => set("machineCategory", v)}
                options={[
                  { value: "Welding Machine", label: "Welding Machine", icon: Flame },
                  { value: "Machine", label: "Machine", icon: Cog },
                ]}
                variant="primary"
                fullWidth
              />
            </Field>
            <Field label="Machine Code" required help={isEdit ? "Cannot be changed after creation." : "Unique. Cannot be changed after saving."}>
              {isEdit ? (
                <div className="relative">
                  <input value={form.machineCode} disabled className={`${inputClass} pr-8 font-mono`} />
                  <Lock size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              ) : (
                <input {...text("machineCode", "font-mono")} autoFocus placeholder="e.g. MC-001" />
              )}
            </Field>
            <Field label="Machine No" required>
              <input {...text("machineNo")} placeholder="Shop-floor number" />
            </Field>
            <Field label="Brand" required>
              <input {...text("brand")} />
            </Field>
            <Field label="Model" required>
              <input {...text("model")} />
            </Field>
            <Field label="S/No">
              <input {...text("serialNo", "font-mono")} placeholder="Serial number" />
            </Field>
            <Field label="Current">
              <input {...text("current")} placeholder={welding ? "e.g. 400A" : ""} />
            </Field>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          {!welding && (
            <Card icon={Cog} tone="sky" title="Machining" description="Shown on machining process parameters">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Machine Type">
                  <Segmented
                    value={form.machineType}
                    onChange={(v) => set("machineType", v)}
                    options={[
                      { value: "", label: "Not set" },
                      { value: "CNC", label: "CNC" },
                      { value: "Convention", label: "Convention" },
                    ]}
                    fullWidth
                  />
                </Field>
                <Field label="Operation Type">
                  <Segmented
                    value={form.operationType}
                    onChange={(v) => set("operationType", v)}
                    options={[
                      { value: "", label: "Not set" },
                      { value: "Milling", label: "Milling" },
                      { value: "Turning", label: "Turning" },
                    ]}
                    fullWidth
                  />
                </Field>
              </div>
            </Card>
          )}

          <Card icon={Paperclip} tone="violet" title="Notes & attachment" description="Manual, certificate or calibration record">
            <div className="space-y-3">
              <Field label="Remark">
                <textarea value={form.remark} onChange={(e) => set("remark", e.target.value)} rows={3} className={`${textareaClass} resize-y`} />
              </Field>
              <Field label="Attachment" help="PDF or image.">
                {form.uploadUrl ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                    <Paperclip size={13} className="shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate-700">{fileNameOf(form.uploadUrl)}</span>
                    <a href={form.uploadUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "xs")}>
                      <Eye size={11} /> Open
                    </a>
                    <button type="button" onClick={() => set("uploadUrl", "")} className={buttonClass("ghost", "xs")} aria-label="Remove attachment">
                      <X size={11} />
                    </button>
                  </div>
                ) : (
                  <label className={`${buttonClass("secondary", "md")} cursor-pointer ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {uploading ? "Uploading…" : "Attach file"}
                    <input type="file" accept="application/pdf,image/png,image/jpeg,image/gif" className="sr-only" onChange={handleUpload} disabled={uploading} />
                  </label>
                )}
              </Field>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
