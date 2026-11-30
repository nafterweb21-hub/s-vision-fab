"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, Ban, Eye, FileText, Loader2, Lock, Pencil, Plus, Power, Save, ScrollText, SearchX, StickyNote } from "lucide-react";
import { Badge, Card, EmptyState, Field, StatusBadge, buttonClass, inputClass, readOnlyClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { FormError } from "@/components/master-profile/ProfileParts";
import { customConfirm } from "@/lib/customConfirm";
import {
  createTermsConditionProfile,
  getTermsConditionsList,
  toggleTermsConditionStatus,
  updateTermsConditionProfile,
  voidTermsConditionProfile,
} from "./actions";

type TermsItem = {
  id: string;
  /** Immutable once saved. */
  name: string;
  content: string;
  remark: string | null;
  status: string;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type ActionResult = { success: boolean; data?: unknown; error?: string };

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
const lineCount = (s: string) => s.split(/\r?\n/).filter((l) => l.trim()).length;

function Breadcrumb({ current, onRoot }: { current?: string; onRoot?: () => void }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <button type="button" onClick={onRoot} className="hover:text-slate-600">Terms &amp; Conditions</button>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Terms &amp; Conditions</span>
      )}
    </nav>
  );
}

export default function TermsConditionPage() {
  const [items, setItems] = useState<TermsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  /** null = list; "new" = create form; a TermsItem = edit form. */
  const [editing, setEditing] = useState<TermsItem | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await getTermsConditionsList();
    if (res.success && res.data) setItems(res.data as TermsItem[]);
    else setError(res.error || "Failed to load terms and conditions.");
    setLoading(false);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const x of items) {
      if (x.status === "Void") c.Void += 1;
      else {
        c.All += 1;
        if (x.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [items]);

  const q = search.trim().toLowerCase();
  const visible = items
    .filter((x) => (tab === "All" ? x.status !== "Void" : tab === "Inactive" ? x.status !== "Active" && x.status !== "Void" : x.status === tab))
    .filter((x) => !q || [x.name, x.content, x.remark].some((v) => (v || "").toLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const run = async (x: TermsItem, action: () => Promise<ActionResult>, done: string) => {
    setBusyId(x.id);
    try {
      const res = await action();
      if (!res.success) throw new Error(res.error || "Failed to update profile.");
      if (res.data) setItems((prev) => prev.map((y) => (y.id === x.id ? (res.data as TermsItem) : y)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (x: TermsItem) => run(x, () => toggleTermsConditionStatus(x.id), `${x.name} is now ${x.status === "Active" ? "Inactive" : "Active"}.`);
  const voidTerms = async (x: TermsItem) => {
    if (!(await customConfirm(`Void "${x.name}"? It will no longer be offered on new quotations; existing quotations keep their text. This cannot be undone.`))) return;
    void run(x, () => voidTermsConditionProfile(x.id), `${x.name} voided.`);
  };

  if (editing) {
    return (
      <TermsForm
        item={editing === "new" ? null : editing}
        onCancel={() => setEditing(null)}
        onSaved={(saved, isNew) => {
          setItems((prev) => (isNew ? [saved, ...prev] : prev.map((x) => (x.id === saved.id ? saved : x))));
          setEditing(null);
        }}
      />
    );
  }

  const addButton = (
    <button type="button" onClick={() => setEditing("new")} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Terms &amp; Conditions
    </button>
  );
  const firstLoad = loading && items.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <ScrollText size={18} />
          </span>
          <div className="min-w-0">
            <Breadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Terms &amp; Conditions Profile</h1>
            <p className="text-xs text-slate-500">Reusable terms text picked on quotations. Picking one copies its text into the quotation, so later edits here don&apos;t change saved quotations.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All profiles" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by name, content or remark..."
          refreshing={loading && items.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading terms and conditions..." />
        ) : error ? (
          <div>
            <ErrorBlock message={error} />
            <div className="px-4 pb-4">
              <button type="button" onClick={load} className={buttonClass("secondary", "md")}>
                Retry
              </button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title="No profiles match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={ScrollText} title="No terms & conditions yet." description="Save the terms you quote with, e.g. Standard Export Terms." action={addButton} />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Name</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Content</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Updated</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((x) => {
                  const voided = x.status === "Void";
                  const busy = busyId === x.id;
                  const lines = lineCount(x.content);
                  return (
                    <tr key={x.id} className={`group align-top transition-colors ${voided ? "opacity-60" : "hover:bg-indigo-50/40"}`}>
                      <td className="py-2 pl-4 pr-3">
                        <div className="flex min-w-0 max-w-[280px] items-start gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
                            <FileText size={13} />
                          </span>
                          <div className="min-w-0">
                            <p className={`truncate font-medium ${voided ? "text-slate-500 line-through" : "text-slate-800"}`} title={x.name}>
                              {x.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {lines} {lines === 1 ? "line" : "lines"}
                              {x.remark ? ` · ${x.remark}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden max-w-[460px] px-3 py-2 md:table-cell">
                        <p className="line-clamp-2 whitespace-pre-line text-xs leading-relaxed text-slate-600" title={x.content}>
                          {x.content}
                        </p>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-xs text-slate-500 lg:table-cell">{fmtDate(x.updatedAt)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={x.status} tone={voided ? "rose" : undefined} />
                      </td>
                      <td className="px-4 py-2">
                        {!voided && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button type="button" onClick={() => setEditing(x)} className={buttonClass("secondary", "sm")}>
                              <Pencil size={12} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => toggle(x)}
                              disabled={busy}
                              className={buttonClass(x.status === "Active" ? "warn" : "success", "sm")}
                              title={x.status === "Active" ? "Deactivate" : "Activate"}
                            >
                              <Power size={12} />
                              <span className="hidden sm:inline">{x.status === "Active" ? "Deactivate" : "Activate"}</span>
                            </button>
                            <button type="button" onClick={() => voidTerms(x)} disabled={busy} className={buttonClass("danger", "sm")} title="Void">
                              <Ban size={12} />
                              <span className="hidden sm:inline">Void</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!error && items.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{items.length}</span> profiles
        </p>
      )}
    </div>
  );
}

function TermsForm({ item, onCancel, onSaved }: { item: TermsItem | null; onCancel: () => void; onSaved: (saved: TermsItem, isNew: boolean) => void }) {
  const isEdit = !!item;
  const [name, setName] = useState(item?.name ?? "");
  const [content, setContent] = useState(item?.content ?? "");
  const [remark, setRemark] = useState(item?.remark ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<Set<"name" | "content">>(new Set());

  const clearMissing = (k: "name" | "content") => {
    if (missing.has(k)) setMissing((m) => new Set([...m].filter((x) => x !== k)));
  };
  const invalid = (k: "name" | "content") => (missing.has(k) ? "border-rose-300 bg-rose-50/40" : "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const empty: ["name" | "content", string][] = [];
    if (!isEdit && !name.trim()) empty.push(["name", "Name"]);
    if (!content.trim()) empty.push(["content", "Content"]);
    if (empty.length) {
      setMissing(new Set(empty.map(([k]) => k)));
      setError(`Please fill: ${empty.map(([, l]) => l).join(", ")}.`);
      return;
    }

    setSaving(true);
    const res: ActionResult = isEdit
      ? await updateTermsConditionProfile(item!.id, { content, remark })
      : await createTermsConditionProfile({ name: name.trim(), content, remark });
    if (res.success && res.data) {
      toast.success(isEdit ? "Terms & conditions updated." : "Terms & conditions created.");
      onSaved(res.data as TermsItem, !isEdit);
    } else {
      setError(res.error || "Failed to save profile.");
      setSaving(false);
    }
  };

  const title = isEdit ? item!.name : name.trim() || "New Terms & Conditions";
  const lines = lineCount(content);

  return (
    <form onSubmit={submit} className="w-full space-y-4" noValidate>
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-600/15">
              <ScrollText size={15} />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="hidden sm:block">
                <Breadcrumb current={isEdit ? "Edit" : "New"} onRoot={onCancel} />
              </div>
              <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 sm:hidden">
                <ArrowLeft size={12} /> Terms &amp; Conditions
              </button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{title}</h1>
                {isEdit ? <StatusBadge status={item!.status} size="md" /> : <Badge tone="amber" dot size="md">New</Badge>}
              </div>
              {isEdit && (
                <p className="text-[11px] text-slate-400">
                  Created {fmtDate(item!.createdAt)} · Updated {fmtDate(item!.updatedAt)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button type="button" onClick={onCancel} className={buttonClass("ghost", "md")}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Save Changes" : "Create Profile"}
            </button>
          </div>
        </div>
      </div>

      <FormError message={error} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card icon={ScrollText} tone="indigo" title="Terms & conditions" description="Name is locked once saved; the text can be edited">
            <div className="space-y-3">
              <Field label="Name" required={!isEdit} error={missing.has("name") ? "Required" : undefined} help={isEdit ? undefined : "Shown in the picker on quotations. Must be unique."}>
                {isEdit ? (
                  <div className={`${readOnlyClass} flex items-center justify-between`}>
                    <span className="truncate">{item!.name}</span> <Lock size={12} className="shrink-0 text-slate-400" />
                  </div>
                ) : (
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearMissing("name");
                    }}
                    autoFocus
                    placeholder="e.g. Standard Export Terms"
                    className={`${inputClass} ${invalid("name")}`}
                  />
                )}
              </Field>
              <Field
                label="Content"
                required
                error={missing.has("content") ? "Required" : undefined}
                help={`${lines} ${lines === 1 ? "line" : "lines"} · ${content.length} characters. One term per line; line breaks are kept on the quotation.`}
              >
                <textarea
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    clearMissing("content");
                  }}
                  autoFocus={isEdit}
                  rows={14}
                  placeholder={"1. Prices are ex-works unless stated otherwise.\n2. Payment as per agreed payment term.\n3. Validity: 30 days from quotation date."}
                  className={`${textareaClass} resize-y leading-relaxed ${invalid("content")}`}
                />
              </Field>
            </div>
          </Card>

          <Card icon={StickyNote} tone="slate" title="Remark" description="Internal note, not printed">
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={3} placeholder="Optional notes, e.g. which customers this is for..." className={`${textareaClass} resize-y`} />
          </Card>
        </div>

        <Card icon={Eye} tone="slate" title="Preview" description="How the text reads on a quotation" className="xl:sticky xl:top-20 xl:self-start">
          {content.trim() ? (
            <div className="max-h-[520px] overflow-y-auto rounded-md border border-slate-100 bg-slate-50/60 p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Terms &amp; Conditions</p>
              <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">{content.trim()}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Start typing the content to see a preview.</p>
          )}
        </Card>
      </div>
    </form>
  );
}
