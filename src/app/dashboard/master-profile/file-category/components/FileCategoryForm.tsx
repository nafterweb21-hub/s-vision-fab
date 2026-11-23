"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, Folder, Loader2, Lock, Save } from "lucide-react";
import { Badge, Card, Field, StatusBadge, buttonClass, inputClass, textareaClass } from "@/components/form-ui";
import { FormError } from "@/components/master-profile/ProfileParts";
import { createFileCategoryProfile, updateFileCategoryProfile } from "../actions";
import { FILE_CATEGORY_BASE, FileCategoryBreadcrumb } from "./file-category-shared";

export default function FileCategoryForm({ category }: { category?: { id: string; name: string; remark: string | null; status: string } }) {
  const router = useRouter();
  const isEdit = !!category;
  const [name, setName] = useState(category?.name ?? "");
  const [remark, setRemark] = useState(category?.remark ?? "");
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isEdit && !name.trim()) {
      setNameError(true);
      return setError("File Category name is required.");
    }
    setSaving(true);
    const res = isEdit ? await updateFileCategoryProfile(category!.id, { remark }) : await createFileCategoryProfile({ name, remark });
    if (!res.success) {
      setSaving(false);
      return setError(res.error || "Failed to save file category.");
    }
    toast.success(isEdit ? "File category updated." : `"${name.trim()}" created.`);
    router.push(FILE_CATEGORY_BASE);
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <Folder size={14} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <FileCategoryBreadcrumb current={isEdit ? "Edit" : "New"} />
              </div>
              <Link href={FILE_CATEGORY_BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> File Category Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{name.trim() || "New File Category"}</h1>
                {isEdit ? <StatusBadge status={category!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={FILE_CATEGORY_BASE} className={buttonClass("ghost", "md")}>
              Cancel
            </Link>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Category"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <Card icon={Folder} tone="indigo" title="File category" description="Shown when uploading files to a Work Order" className="max-w-2xl">
        <div className="space-y-3">
          <Field
            label="Category Name"
            required
            error={nameError ? "Required" : undefined}
            help={isEdit ? "Cannot be changed after creation." : "Must be unique. Cannot be changed after saving."}
          >
            {isEdit ? (
              <div className="relative">
                <input value={name} disabled className={`${inputClass} pr-8`} />
                <Lock size={12} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            ) : (
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(false);
                }}
                autoFocus
                maxLength={100}
                placeholder="e.g. Drawings"
                className={`${inputClass} ${nameError ? "border-rose-300 bg-rose-50/40" : ""}`}
              />
            )}
          </Field>
          <Field label="Remark">
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={4} placeholder="What goes in this category..." className={`${textareaClass} resize-y`} />
          </Field>
        </div>
      </Card>
    </form>
  );
}
