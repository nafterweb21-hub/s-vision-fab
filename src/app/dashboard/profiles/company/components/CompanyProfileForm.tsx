"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Building2, FileBadge, ImageUp, Loader2, Printer, Save, Settings2, Upload } from "lucide-react";
import { Badge, Card, Field, StatusBadge, buttonClass, checkboxClass, inputClass, textareaClass } from "@/components/form-ui";
import { FormError } from "@/components/master-profile/ProfileParts";
import { COMPANY_BASE, CompanyBreadcrumb, logoSrc, type CompanyProfile } from "./company-shared";

type FormState = Omit<CompanyProfile, "id" | "status" | "email" | "website" | "rocNo" | "msmeNo" | "sezTaxRate"> & {
  email: string;
  website: string;
  rocNo: string;
  msmeNo: string;
  sezTaxRate: string;
};

const EMPTY: FormState = {
  companyName: "",
  address: "",
  phoneNo: "",
  faxNo: "",
  email: "",
  website: "",
  rocNo: "",
  msmeNo: "",
  gstRegistrationNo: "",
  uploadUrl: "",
  logoName: "",
  footerName: "",
  allowPoForWo: false,
  as9100RequirementNote: false,
  sezTaxRate: "0",
};

const REQUIRED: [keyof FormState, string][] = [
  ["companyName", "Company Name"],
  ["address", "Address"],
  ["phoneNo", "Phone No"],
  ["faxNo", "Fax No"],
  ["gstRegistrationNo", "GST Registration No"],
  ["uploadUrl", "Company Logo"],
  ["logoName", "Logo Name"],
  ["footerName", "Footer Name"],
];

function toForm(p: CompanyProfile): FormState {
  return {
    companyName: p.companyName ?? "",
    address: p.address ?? "",
    phoneNo: p.phoneNo ?? "",
    faxNo: p.faxNo ?? "",
    email: p.email ?? "",
    website: p.website ?? "",
    rocNo: p.rocNo ?? "",
    msmeNo: p.msmeNo ?? "",
    gstRegistrationNo: p.gstRegistrationNo ?? "",
    uploadUrl: p.uploadUrl ?? "",
    logoName: p.logoName ?? "",
    footerName: p.footerName ?? "",
    allowPoForWo: !!p.allowPoForWo,
    as9100RequirementNote: !!p.as9100RequirementNote,
    sezTaxRate: String(p.sezTaxRate ?? 0),
  };
}

export default function CompanyProfileForm({ initialData }: { initialData?: CompanyProfile | null }) {
  const router = useRouter();
  const isEdit = !!initialData?.id;
  const [form, setForm] = useState<FormState>(initialData ? toForm(initialData) : EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<keyof FormState>>(new Set());

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (missing.has(key)) setMissing((m) => new Set([...m].filter((k) => k !== key)));
  };
  const text = (key: keyof FormState) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
    className: `${key === "address" ? `${textareaClass} resize-y` : inputClass} ${missing.has(key) ? "border-rose-300 bg-rose-50/40" : ""}`,
  });
  const err = (key: keyof FormState) => (missing.has(key) ? "Required" : undefined);

  const handleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const data = new FormData();
      data.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: data });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error || "Logo upload failed.");
      setForm((prev) => ({ ...prev, uploadUrl: json.url, logoName: prev.logoName || file.name }));
      setMissing((m) => new Set([...m].filter((k) => k !== "uploadUrl" && k !== "logoName")));
    } catch (er) {
      setError(er instanceof Error ? er.message : "Logo upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty = REQUIRED.filter(([k]) => !String(form[k]).trim());
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, label]) => label).join(", ")}.`);
      return;
    }
    const sez = Number(form.sezTaxRate || 0);
    if (!Number.isFinite(sez) || sez < 0 || sez > 100) {
      setError("SEZ Tax Rate must be between 0 and 100.");
      return;
    }

    setSaving(true);
    try {
      const { companyName, ...rest } = form;
      // Name is fixed after creation, so an edit never sends it.
      const payload = isEdit ? { ...rest, sezTaxRate: sez } : { ...rest, companyName, sezTaxRate: sez };
      const res = await fetch(isEdit ? `/api/profiles/company/${initialData!.id}` : "/api/profiles/company", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save company profile.");
      toast.success(isEdit ? "Company profile updated." : "Company profile created.");
      router.push(COMPANY_BASE);
      router.refresh();
    } catch (er) {
      setError(er instanceof Error ? er.message : "Failed to save company profile.");
      setSaving(false);
    }
  };

  const src = logoSrc(form.uploadUrl);
  const title = form.companyName.trim() || "New Company";

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-500/15">
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded logo, may be a data: URI
                <img src={src} alt="" className="max-h-8 max-w-8 object-contain" />
              ) : (
                <Building2 size={15} />
              )}
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <CompanyBreadcrumb current={isEdit ? "Edit" : "New"} />
              </div>
              <Link href={COMPANY_BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Company Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={initialData!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={COMPANY_BASE} className={buttonClass("ghost", "md")}>
              Cancel
            </Link>
            <button type="submit" disabled={saving || uploading} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Company"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card icon={Building2} tone="indigo" title="Company details" description="Printed in the letterhead of every document">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Company Name"
                required
                className="sm:col-span-2"
                error={err("companyName")}
                help={isEdit ? "Cannot be changed after creation." : "Must be unique. Cannot be changed after saving."}
              >
                {isEdit ? (
                  <input value={form.companyName} disabled className={inputClass} />
                ) : (
                  <input {...text("companyName")} autoFocus placeholder="e.g. Vision One Pte Ltd" />
                )}
              </Field>
              <Field label="Address" required className="sm:col-span-2" error={err("address")}>
                <textarea {...text("address")} rows={3} placeholder="Full registered address" />
              </Field>
              <Field label="Phone No" required error={err("phoneNo")}>
                <input {...text("phoneNo")} placeholder="+65 ..." />
              </Field>
              <Field label="Fax No" required error={err("faxNo")}>
                <input {...text("faxNo")} placeholder="+65 ..." />
              </Field>
              <Field label="Email">
                <input {...text("email")} type="email" placeholder="info@company.com" />
              </Field>
              <Field label="Website">
                <input {...text("website")} placeholder="www.company.com" />
              </Field>
            </div>
          </Card>

          <Card icon={FileBadge} tone="sky" title="Registration" description="Statutory numbers shown on printouts">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="GST Registration No" required error={err("gstRegistrationNo")}>
                <input {...text("gstRegistrationNo")} className={`${text("gstRegistrationNo").className} font-mono`} placeholder="GST No" />
              </Field>
              <Field label="ROC No">
                <input {...text("rocNo")} className={`${inputClass} font-mono`} placeholder="Company registration no" />
              </Field>
              <Field label="MSME No" help="Printed on invoices when set.">
                <input {...text("msmeNo")} className={`${inputClass} font-mono`} />
              </Field>
              <Field label="SEZ Tax Rate (%)" help="Applied to customers marked as SEZ.">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={form.sezTaxRate}
                  onChange={(e) => set("sezTaxRate", e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card icon={Printer} tone="violet" title="Branding & printouts" description="Logo in the header, footer text at the bottom">
            <div className="space-y-3">
              <Field label="Company Logo" required error={err("uploadUrl")} help="PNG, JPG or GIF.">
                <div className={`flex items-center gap-3 rounded-lg border border-dashed p-2.5 ${missing.has("uploadUrl") ? "border-rose-300 bg-rose-50/40" : "border-slate-300 bg-slate-50/50"}`}>
                  <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element -- uploaded logo, may be a data: URI
                      <img src={src} alt="Company logo preview" className="max-h-14 max-w-[104px] object-contain" />
                    ) : (
                      <ImageUp size={18} className="text-slate-300" />
                    )}
                  </div>
                  <label className={`${buttonClass("secondary", "md")} cursor-pointer ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                    {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                    {uploading ? "Uploading…" : src ? "Replace logo" : "Upload logo"}
                    <input type="file" accept="image/png,image/jpeg,image/gif" className="sr-only" onChange={handleLogo} disabled={uploading} />
                  </label>
                </div>
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Logo Name" required error={err("logoName")}>
                  <input {...text("logoName")} placeholder="Logo file name" />
                </Field>
                <Field label="Footer Name" required error={err("footerName")}>
                  <input {...text("footerName")} placeholder="Footer text" />
                </Field>
              </div>
            </div>
          </Card>

          <Card icon={Settings2} tone="emerald" title="Options" description="Purchasing and printout behaviour">
            <div className="space-y-2">
              <Toggle
                checked={form.allowPoForWo}
                onChange={(v) => set("allowPoForWo", v)}
                title="Allow to create PO for WO"
                description="Purchase Orders from this company can be tied to Work Orders."
              />
              <Toggle
                checked={form.as9100RequirementNote}
                onChange={(v) => set("as9100RequirementNote", v)}
                title="AS9100 Requirement Note required"
                description="Adds the AS9100 supplier note block to PR, PO, PO-Subcon and SRF printouts."
              />
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}

function Toggle({ checked, onChange, title, description }: { checked: boolean; onChange: (v: boolean) => void; title: string; description: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors ${
        checked ? "border-indigo-200 bg-indigo-50/50" : "border-slate-200 hover:bg-slate-50"
      }`}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className={`${checkboxClass} mt-0.5`} />
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-slate-800">{title}</span>
        <span className="block text-[11px] text-slate-500">{description}</span>
      </span>
    </label>
  );
}
