"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, BadgeCheck, Contact, IdCard, Loader2, Lock, Save, UserRound } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Badge, Card, Field, InitialsAvatar, Segmented, StatusBadge, buttonClass, inputClass, selectTriggerClass } from "@/components/form-ui";
import { FormError } from "@/components/master-profile/ProfileParts";
import { EMPLOYEE_BASE, EMPLOYMENT_TYPE_OPTIONS, EmployeeBreadcrumb, type EmployeeRecord } from "./employee-shared";

type FormState = {
  code: string;
  name: string;
  aadharNumber: string;
  designation: string;
  roleProfileId: string;
  email: string;
  mobileNo: string;
  gender: string;
  doj: string;
  employmentType: string;
};

type Errors = Partial<Record<keyof FormState, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EmployeeForm({
  employee,
  designations,
  roles,
}: {
  employee?: EmployeeRecord | null;
  designations: { id: string; designation: string }[];
  roles: { id: string; name: string }[];
}) {
  const router = useRouter();
  const isEdit = !!employee;
  const [form, setForm] = useState<FormState>({
    code: employee?.code ?? "",
    name: employee?.name ?? "",
    aadharNumber: employee?.aadharNumber ?? "",
    designation: employee?.designation ?? "",
    roleProfileId: employee?.roleProfileId ?? "",
    email: employee?.email ?? "",
    mobileNo: employee?.mobileNo ?? "",
    gender: employee?.gender ?? "",
    doj: employee?.doj ?? "",
    employmentType: employee?.employmentType ?? "Citizen",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const invalid = (k: keyof FormState) => (errors[k] ? "border-rose-300 bg-rose-50/40" : "");

  // A designation that has since been deactivated still shows on an existing record.
  const designationOptions =
    form.designation && !designations.some((d) => d.designation === form.designation)
      ? [{ id: "__current", designation: form.designation }, ...designations]
      : designations;

  const validate = () => {
    const e: Errors = {};
    if (!form.code.trim()) e.code = "Employee Code is required.";
    if (!form.name.trim()) e.name = "Employee Name is required.";
    if (!form.aadharNumber.trim()) e.aadharNumber = "Aadhar Number is required.";
    if (!form.email.trim()) e.email = "Email is required.";
    else if (!EMAIL_RE.test(form.email.trim())) e.email = "Enter a valid email address.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    if (!validate()) return;

    setSaving(true);
    try {
      // Name is immutable after creation, so an edit never sends it.
      const { name, ...rest } = form;
      const payload = isEdit ? rest : { ...rest, name };
      const res = await fetch(isEdit ? `/api/employees/${employee!.id}` : "/api/employees", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to save employee profile.");
      toast.success(isEdit ? `${form.name} updated.` : `${form.name.trim()} created.`);
      router.push(EMPLOYEE_BASE);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save employee profile.");
      setSaving(false);
    }
  };

  const title = form.name.trim() || "New Employee";

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {form.name.trim() ? (
              <InitialsAvatar name={form.name} size="md" />
            ) : (
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-500/15">
                <UserRound size={14} />
              </span>
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <EmployeeBreadcrumb current={isEdit ? form.code || "Edit" : "New"} />
              </div>
              <Link href={EMPLOYEE_BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Employee Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={employee!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={EMPLOYEE_BASE} className={buttonClass("ghost", "md")}>
              Cancel
            </Link>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Employee"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={formError} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
        <Card icon={IdCard} tone="indigo" title="Identity" description="Code, name and ID number" className="xl:self-start">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Employee Code" required error={errors.code} help={!errors.code ? "Must be unique." : undefined}>
              <input
                value={form.code}
                onChange={(e) => set("code", e.target.value)}
                autoFocus={!isEdit}
                placeholder="e.g. EMP001"
                className={`${inputClass} font-mono ${invalid("code")}`}
              />
            </Field>
            <Field
              label="Aadhar Number"
              required
              error={errors.aadharNumber}
              help={!errors.aadharNumber ? "Unique. Printed on CoC." : undefined}
            >
              <input
                value={form.aadharNumber}
                onChange={(e) => set("aadharNumber", e.target.value)}
                inputMode="numeric"
                placeholder="e.g. 123456789012"
                className={`${inputClass} font-mono ${invalid("aadharNumber")}`}
              />
            </Field>
            <Field
              label="Employee Name"
              required
              className="sm:col-span-2"
              error={errors.name}
              help={!errors.name ? (isEdit ? "Cannot be changed after creation." : "Cannot be changed after saving.") : undefined}
            >
              {isEdit ? (
                <div className="relative">
                  <input value={form.name} disabled className={`${inputClass} pr-8`} />
                  <Lock size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              ) : (
                <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Full name" className={`${inputClass} ${invalid("name")}`} />
              )}
            </Field>
            <Field label="Gender">
              <Segmented
                value={form.gender}
                onChange={(v) => set("gender", v)}
                options={[
                  { value: "", label: "Not set" },
                  { value: "Male", label: "Male" },
                  { value: "Female", label: "Female" },
                ]}
              />
            </Field>
            <Field label="Date of Joining">
              <input type="date" value={form.doj} onChange={(e) => set("doj", e.target.value)} className={inputClass} />
            </Field>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card icon={BadgeCheck} tone="violet" title="Role & employment" description="What this employee does and can access">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Designation" help="Controls which routing processes this employee can run in the terminal.">
                <SearchableSelect value={form.designation} onChange={(e) => set("designation", e.target.value)} className={`${selectTriggerClass} w-full`}>
                  <option value="">No designation</option>
                  {designationOptions.map((d) => (
                    <option key={d.id} value={d.designation}>
                      {d.designation}
                    </option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label="Role">
                <SearchableSelect value={form.roleProfileId} onChange={(e) => set("roleProfileId", e.target.value)} className={`${selectTriggerClass} w-full`}>
                  <option value="">No role</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </SearchableSelect>
              </Field>
              <Field label="Employment Type" className="sm:col-span-2">
                <SearchableSelect value={form.employmentType} onChange={(e) => set("employmentType", e.target.value)} className={`${selectTriggerClass} w-full`}>
                  {EMPLOYMENT_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SearchableSelect>
              </Field>
            </div>
          </Card>

          <Card icon={Contact} tone="sky" title="Contact" description="Email is used for notifications">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Email" required error={errors.email}>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="name@company.com"
                  className={`${inputClass} ${invalid("email")}`}
                />
              </Field>
              <Field label="Mobile No">
                <input value={form.mobileNo} onChange={(e) => set("mobileNo", e.target.value)} inputMode="tel" placeholder="e.g. 98765432" className={inputClass} />
              </Field>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}
