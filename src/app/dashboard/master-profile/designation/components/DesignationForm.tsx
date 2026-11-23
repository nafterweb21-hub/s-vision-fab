"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, Briefcase, Loader2, Lock, MessageSquareText, Save } from "lucide-react";
import { Badge, Card, Field, StatusBadge, buttonClass, inputClass, textareaClass } from "@/components/form-ui";
import { FormError } from "@/components/master-profile/ProfileParts";
import { createDesignationProfileItem, updateDesignationProfileItem } from "../actions";
import { DESIGNATION_BASE, DesignationBreadcrumb } from "./designation-shared";

export type DesignationFormData = {
  id: string;
  designation: string;
  remark: string | null;
  status: string;
  voided: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
};

const fmt = (v: string) =>
  new Date(v).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function DesignationForm({ item }: { item?: DesignationFormData | null }) {
  const router = useRouter();
  const isEdit = !!item;
  const readOnly = !!item?.voided;
  const [designation, setDesignation] = useState(item?.designation ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEdit && !designation.trim()) {
      setNameError("Designation is required.");
      return;
    }
    startTransition(async () => {
      const res = isEdit
        ? await updateDesignationProfileItem(item!.id, { remark })
        : await createDesignationProfileItem({ designation, remark });
      if (!res.success) {
        setError(res.error);
        return;
      }
      toast.success(isEdit ? `${item!.designation} updated.` : `${designation.trim()} created.`);
      router.push(DESIGNATION_BASE);
      router.refresh();
    });
  };

  const title = (isEdit ? item!.designation : designation.trim()) || "New Designation";

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Briefcase size={14} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <DesignationBreadcrumb current={isEdit ? "Edit" : "New"} />
              </div>
              <Link href={DESIGNATION_BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Designation Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {!isEdit ? (
                  <Badge tone="amber" dot size="md">New</Badge>
                ) : item!.voided ? (
                  <Badge tone="rose" dot size="md">Void</Badge>
                ) : (
                  <StatusBadge status={item!.status} size="md" />
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={DESIGNATION_BASE} className={buttonClass("ghost", "md")}>
              {readOnly ? "Back" : "Cancel"}
            </Link>
            {!readOnly && (
              <button type="submit" disabled={isPending} className={buttonClass("primary", "md")}>
                {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {isEdit ? "Save Changes" : "Create Designation"}
              </button>
            )}
          </div>
        </div>
      </div>

      <FormError message={error} />
      {readOnly && (
        <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-600">This designation is voided and can no longer be changed.</p>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Briefcase} tone="indigo" title="Designation" description="Job title assigned to employees" className="xl:col-span-2">
          <div className="space-y-3">
            <Field
              label="Designation"
              required
              error={nameError ?? undefined}
              help={
                isEdit
                  ? "Cannot be changed: employees and process mappings refer to it by name."
                  : "Must be unique. Cannot be changed after saving."
              }
            >
              {isEdit ? (
                <div className="relative">
                  <input value={designation} disabled className={`${inputClass} pr-8`} />
                  <Lock size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              ) : (
                <input
                  value={designation}
                  onChange={(e) => {
                    setDesignation(e.target.value);
                    setNameError(null);
                  }}
                  autoFocus
                  maxLength={100}
                  placeholder="e.g. Welder, QC Inspector"
                  className={`${inputClass} ${nameError ? "border-rose-300 bg-rose-50/40" : ""}`}
                />
              )}
            </Field>
            <Field label="Remark">
              <textarea
                rows={4}
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                disabled={readOnly}
                placeholder="Optional notes about this designation..."
                className={`${textareaClass} resize-y`}
              />
            </Field>
          </div>
        </Card>

        {isEdit && (
          <Card icon={MessageSquareText} tone="slate" title="Record" description="Audit trail" className="xl:self-start">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[13px] xl:grid-cols-1">
              <div>
                <dt className="text-[11px] text-slate-400">Created</dt>
                <dd className="text-slate-700">{fmt(item!.createdAt)}</dd>
                {item!.createdBy && <dd className="text-[11px] text-slate-400">by {item!.createdBy}</dd>}
              </div>
              <div>
                <dt className="text-[11px] text-slate-400">Last updated</dt>
                <dd className="text-slate-700">{fmt(item!.updatedAt)}</dd>
                {item!.updatedBy && <dd className="text-[11px] text-slate-400">by {item!.updatedBy}</dd>}
              </div>
            </dl>
          </Card>
        )}
      </div>
    </form>
  );
}
