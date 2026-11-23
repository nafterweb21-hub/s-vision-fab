"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Ban,
  Contact,
  Loader2,
  MapPin,
  Pencil,
  Power,
  SearchX,
  Settings2,
  Star,
  Users,
} from "lucide-react";
import {
  Badge,
  Card,
  EmptyState,
  Field,
  InitialsAvatar,
  StatusBadge,
  buttonClass,
  checkboxClass,
  inputClass,
  textareaClass,
  type Tone,
} from "@/components/form-ui";
import {
  ErrorBlock,
  LoadingBlock,
  SearchBar,
  SelectionBar,
  StatusTiles,
  ToolbarBtn,
} from "@/components/purchasing/DocListParts";

// Shared form-ui building blocks for the Supplier and Customer profile screens.

export type SaveResult = { success: boolean; error?: string };

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function ProfileBreadcrumb({ current, parent }: { current: string; parent?: { label: string; href: string } }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Parties</span>
      <span>/</span>
      {parent ? (
        <>
          <Link href={parent.href} className="hover:text-slate-600">{parent.label}</Link>
          <span>/</span>
        </>
      ) : null}
      <span className="text-slate-500">{current}</span>
    </nav>
  );
}

export function ProfilePageHeader({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <ProfileBreadcrumb current={title} />
          <h1 className="text-lg font-semibold leading-tight text-slate-900">{title}</h1>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700">
      <Ban size={14} className="shrink-0" />
      <span className="font-medium">{message}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

const LIST_TABS = ["All", "Active", "Inactive"] as const;
type ListTab = (typeof LIST_TABS)[number];
const listTone = (t: ListTab): Tone => (t === "All" ? "indigo" : t === "Active" ? "emerald" : "slate");

export type ProfileRow = {
  id: string;
  code: string;
  name: string;
  status: string;
  contacts: number;
  addresses: number;
};

export type ExtraColumn<T> = {
  header: string;
  /** Tailwind responsive visibility for the column, e.g. "hidden md:table-cell". */
  className?: string;
  render: (row: T) => React.ReactNode;
};

/**
 * Status tiles + search + selection toolbar + table for a master-profile list.
 * Filtering is client-side: master lists are small and already fully loaded.
 */
export function ProfileList<T extends ProfileRow>({
  rows,
  loading,
  error,
  noun,
  searchPlaceholder,
  extraColumns = [],
  matches,
  onManage,
  manageHref,
  onToggleStatus,
  onRemove,
  removeLabel,
  busy,
  emptyIcon,
  emptyAction,
}: {
  rows: T[];
  loading: boolean;
  error: string | null;
  /** Singular noun, e.g. "supplier". */
  noun: string;
  searchPlaceholder: string;
  extraColumns?: ExtraColumn<T>[];
  /** Extra search matching beyond code and name. */
  matches?: (row: T, q: string) => boolean;
  onManage?: (row: T) => void;
  manageHref?: (row: T) => string;
  onToggleStatus: (row: T) => Promise<void> | void;
  onRemove: (row: T) => Promise<void> | void;
  removeLabel: string;
  busy: boolean;
  emptyIcon: LucideIcon;
  emptyAction?: React.ReactNode;
}) {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ListTab>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const active = rows.filter((r) => r.status === "Active").length;
    return { All: rows.length, Active: active, Inactive: rows.length - active } as Record<ListTab, number>;
  }, [rows]);

  const q = search.trim().toLowerCase();
  const visible = rows.filter(
    (r) =>
      (tab === "All" || (tab === "Active" ? r.status === "Active" : r.status !== "Active")) &&
      (!q || r.code.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || (matches?.(r, q) ?? false))
  );

  const selected = rows.find((r) => r.id === selectedId) || null;
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };
  const firstLoad = loading && rows.length === 0;
  const plural = `${noun}s`;

  const manageButton = (r: T, extra = "") => {
    const content = (
      <>
        <Settings2 size={12} /> Manage
      </>
    );
    return manageHref ? (
      <Link href={manageHref(r)} onClick={(e) => e.stopPropagation()} className={buttonClass("secondary", "sm", extra)}>
        {content}
      </Link>
    ) : (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onManage?.(r);
        }}
        className={buttonClass("secondary", "sm", extra)}
      >
        {content}
      </button>
    );
  };

  return (
    <>
      <StatusTiles
        tabs={LIST_TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? `All ${plural}` : t)}
        tone={listTone}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder={searchPlaceholder}
          refreshing={loading && rows.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        <SelectionBar selectedLabel={selected?.code} onClear={() => setSelectedId(null)} hint={`Select a ${noun} to act on it`}>
          {selected && manageHref ? (
            <Link href={manageHref(selected)} className={buttonClass("secondary", "sm")}>
              <Settings2 size={12} /> Manage
            </Link>
          ) : (
            <ToolbarBtn
              icon={<Settings2 size={12} />}
              label="Manage"
              onClick={() => selected && onManage?.(selected)}
              disabled={!selected || busy}
            />
          )}
          <ToolbarBtn
            icon={<Power size={12} />}
            label={selected && selected.status !== "Active" ? "Activate" : "Deactivate"}
            onClick={() => selected && onToggleStatus(selected)}
            disabled={!selected || busy}
            variant={selected && selected.status !== "Active" ? "success" : "warn"}
          />
          <span className="mx-0.5 hidden h-4 w-px bg-slate-200 sm:inline-block" />
          <ToolbarBtn
            icon={<Ban size={12} />}
            label={removeLabel}
            onClick={async () => {
              if (!selected) return;
              await onRemove(selected);
              setSelectedId(null);
            }}
            disabled={!selected || busy}
            variant="danger"
          />
        </SelectionBar>

        {firstLoad ? (
          <LoadingBlock label={`Loading ${plural}...`} />
        ) : error ? (
          <ErrorBlock message={error} />
        ) : visible.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              tone="slate"
              title={`No ${plural} match these filters`}
              description="Try a different search term or status."
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={emptyIcon}
              tone="indigo"
              title={`No ${plural} yet.`}
              description={`Create your first ${noun} profile to begin.`}
              action={emptyAction}
            />
          )
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="w-8 py-2 pl-4 pr-1 font-medium"><span className="sr-only">Select</span></th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Code</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  {extraColumns.map((c) => (
                    <th key={c.header} className={`px-3 py-2 font-medium ${c.className ?? ""}`}>{c.header}</th>
                  ))}
                  <th className="hidden px-3 py-2 text-center font-medium sm:table-cell">Contacts</th>
                  <th className="hidden px-3 py-2 text-center font-medium sm:table-cell">Addresses</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((r) => {
                  const isSelected = selectedId === r.id;
                  const inactive = r.status !== "Active";
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(isSelected ? null : r.id)}
                      aria-selected={isSelected}
                      className={`group cursor-pointer transition-colors ${isSelected ? "bg-indigo-50/70" : "hover:bg-indigo-50/40"}`}
                    >
                      <td className="py-2 pl-4 pr-1">
                        <input
                          type="radio"
                          checked={isSelected}
                          onChange={() => setSelectedId(r.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select ${r.code}`}
                          className="h-3.5 w-3.5 accent-indigo-600"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-3 py-2 font-mono text-[13px] font-semibold text-indigo-600">{r.code}</td>
                      <td className="px-3 py-2">
                        <div className="flex min-w-0 max-w-[200px] items-center gap-2 sm:max-w-[320px]" title={r.name}>
                          <InitialsAvatar name={r.name} />
                          <span className={`truncate font-medium ${inactive ? "text-slate-500" : "text-slate-800"}`}>{r.name}</span>
                        </div>
                      </td>
                      {extraColumns.map((c) => (
                        <td key={c.header} className={`px-3 py-2 text-slate-600 ${c.className ?? ""}`}>{c.render(r)}</td>
                      ))}
                      <td className="hidden px-3 py-2 text-center sm:table-cell">
                        <CountPill n={r.contacts} />
                      </td>
                      <td className="hidden px-3 py-2 text-center sm:table-cell">
                        <CountPill n={r.addresses} />
                      </td>
                      <td className="px-4 py-2 text-right">{manageButton(r, "lg:opacity-75 lg:group-hover:opacity-100")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!error && rows.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{rows.length}</span> {rows.length === 1 ? noun : plural}
        </p>
      )}
    </>
  );
}

function CountPill({ n }: { n: number }) {
  return (
    <span
      className={`inline-flex min-w-7 justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ring-1 ring-inset ${
        n ? "bg-indigo-50 text-indigo-700 ring-indigo-600/15" : "bg-slate-50 text-slate-400 ring-slate-500/10"
      }`}
    >
      {n}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Contact persons                                                     */
/* ------------------------------------------------------------------ */

export type ContactPersonRow = {
  id: string;
  contactPersonName: string;
  telNo: string | null;
  mobileNo: string | null;
  faxNo: string | null;
  email: string | null;
  designation: string | null;
  status: string;
  isDefault: boolean;
};

export type ContactPersonData = {
  contactPersonName: string;
  telNo: string;
  mobileNo: string;
  faxNo: string;
  email: string;
  designation: string;
};

const EMPTY_CONTACT: ContactPersonData = {
  contactPersonName: "",
  telNo: "",
  mobileNo: "",
  faxNo: "",
  email: "",
  designation: "",
};

function iconBtn(tone: "default" | "danger" = "default") {
  return `inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors disabled:pointer-events-none disabled:opacity-40 ${
    tone === "danger" ? "hover:bg-rose-50 hover:text-rose-600" : "hover:bg-indigo-50 hover:text-indigo-600"
  }`;
}

/** Contact-person editor fields (spec order). Also used on the supplier create page. */
export function ContactFields({
  value,
  onChange,
  faxLabel,
  nameRequired,
}: {
  value: ContactPersonData;
  onChange: (v: ContactPersonData) => void;
  faxLabel: string;
  nameRequired?: boolean;
}) {
  const set = (k: keyof ContactPersonData) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label="Contact Person" required={nameRequired}>
        <input type="text" value={value.contactPersonName} onChange={set("contactPersonName")} placeholder="Full name" className={inputClass} />
      </Field>
      <Field label="Tel No">
        <input type="text" value={value.telNo} onChange={set("telNo")} className={inputClass} />
      </Field>
      <Field label="Mobile No">
        <input type="text" value={value.mobileNo} onChange={set("mobileNo")} className={inputClass} />
      </Field>
      <Field label={faxLabel}>
        <input type="text" value={value.faxNo} onChange={set("faxNo")} className={inputClass} />
      </Field>
      <Field label="Email">
        <input type="email" value={value.email} onChange={set("email")} placeholder="name@company.com" className={inputClass} />
      </Field>
      <Field label="Designation">
        <input type="text" value={value.designation} onChange={set("designation")} placeholder="e.g. Sales Executive" className={inputClass} />
      </Field>
    </div>
  );
}

export function ContactPersonsCard({
  contacts,
  faxLabel,
  busy,
  onSave,
  onToggle,
  onSetDefault,
  onRemove,
  removeLabel,
  emptyHint,
}: {
  contacts: ContactPersonRow[];
  /** Label for the faxNo field ("Fax No" for customers, "GST No" for suppliers). */
  faxLabel: string;
  busy: boolean;
  /** editId null = add. isDefault only applies to add. */
  onSave: (data: ContactPersonData, editId: string | null, isDefault: boolean) => Promise<SaveResult>;
  onToggle: (id: string) => void;
  onSetDefault: (id: string) => void;
  onRemove: (id: string) => void;
  removeLabel: string;
  emptyHint: string;
}) {
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactPersonData>(EMPTY_CONTACT);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditId(null);
    setForm(EMPTY_CONTACT);
    setIsDefault(false);
    setError(null);
    setOpen(true);
  };
  const openEdit = (c: ContactPersonRow) => {
    setEditId(c.id);
    setForm({
      contactPersonName: c.contactPersonName,
      telNo: c.telNo || "",
      mobileNo: c.mobileNo || "",
      faxNo: c.faxNo || "",
      email: c.email || "",
      designation: c.designation || "",
    });
    setIsDefault(c.isDefault);
    setError(null);
    setOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.contactPersonName.trim();
    if (!name) return setError("Contact Person name is required.");
    setError(null);
    setSaving(true);
    try {
      const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as ContactPersonData;
      const res = await onSave(trimmed, editId, isDefault);
      if (res.success) setOpen(false);
      else setError(res.error || "Failed to save contact person.");
    } finally {
      setSaving(false);
    }
  };

  const active = contacts.filter((c) => c.status === "Active").length;

  return (
    <Card
      icon={Users}
      tone="sky"
      title={
        <span className="inline-flex items-center gap-1.5">
          Contact Persons
          {contacts.length > 0 && <Badge tone="sky">{active} / {contacts.length} active</Badge>}
        </span>
      }
      description="People to address on quotations, orders and printouts"
      actions={
        !open && (
          <button type="button" onClick={openAdd} className={buttonClass("secondary", "sm")}>
            <Contact size={12} /> Add Contact
          </button>
        )
      }
      bodyClassName="p-0"
    >
      {open && (
        <form onSubmit={submit} className="space-y-3 border-b border-indigo-100 bg-indigo-50/30 px-4 py-3">
          <p className="text-xs font-semibold text-indigo-700">{editId ? "Edit contact" : "New contact"}</p>
          <FormError message={error} />
          <ContactFields value={form} onChange={setForm} faxLabel={faxLabel} nameRequired />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!editId ? (
              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-600">
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className={checkboxClass} />
                Set as default contact
              </label>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "md")}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
                {saving && <Loader2 size={14} className="animate-spin" />}
                Save Contact
              </button>
            </div>
          </div>
        </form>
      )}

      {contacts.length === 0 ? (
        !open && <EmptyState icon={Users} tone="sky" title="No contact persons yet" description={emptyHint} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2 font-medium">Contact</th>
                <th className="px-3 py-2 font-medium">Tel / Mobile</th>
                <th className="hidden px-3 py-2 font-medium md:table-cell">{faxLabel}</th>
                <th className="px-3 py-2 font-medium">Email</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-4 py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contacts.map((c) => {
                const inactive = c.status !== "Active";
                const editing = open && editId === c.id;
                const phones = [c.telNo, c.mobileNo].filter(Boolean).join(" · ");
                return (
                  <tr key={c.id} className={`group transition-colors ${editing ? "bg-indigo-50/60" : "hover:bg-slate-50/70"}`}>
                    <td className="px-4 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <InitialsAvatar name={c.contactPersonName} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className={`truncate font-medium ${inactive ? "text-slate-500" : "text-slate-800"}`}>{c.contactPersonName}</span>
                            {c.isDefault && <Badge tone="indigo" icon={Star}>Default</Badge>}
                          </div>
                          <p className="truncate text-[11px] text-slate-500">{c.designation || "No designation"}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-600">{phones || <span className="text-slate-300">—</span>}</td>
                    <td className="hidden px-3 py-2 font-mono text-xs text-slate-600 md:table-cell">{c.faxNo || <span className="text-slate-300">—</span>}</td>
                    <td className="max-w-[220px] truncate px-3 py-2 text-xs text-slate-600" title={c.email || undefined}>
                      {c.email || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-2">
                      <RowActions
                        busy={busy}
                        inactive={inactive}
                        isDefault={c.isDefault}
                        onEdit={() => openEdit(c)}
                        onSetDefault={() => onSetDefault(c.id)}
                        onToggle={() => onToggle(c.id)}
                        onRemove={() => onRemove(c.id)}
                        removeLabel={removeLabel}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function RowActions({
  busy,
  inactive,
  isDefault,
  onEdit,
  onSetDefault,
  onToggle,
  onRemove,
  removeLabel,
}: {
  busy: boolean;
  inactive: boolean;
  isDefault: boolean;
  onEdit: () => void;
  onSetDefault: () => void;
  onToggle: () => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <div className="flex items-center justify-end gap-0.5">
      <button type="button" onClick={onEdit} disabled={busy} className={iconBtn()} title="Edit" aria-label="Edit">
        <Pencil size={13} />
      </button>
      <button
        type="button"
        onClick={onSetDefault}
        disabled={busy || isDefault || inactive}
        className={iconBtn()}
        title={isDefault ? "Already default" : inactive ? "Activate before making default" : "Make default"}
        aria-label="Make default"
      >
        <Star size={13} className={isDefault ? "fill-indigo-500 text-indigo-500" : ""} />
      </button>
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        className={`${iconBtn()} ${inactive ? "hover:!bg-emerald-50 hover:!text-emerald-600" : "hover:!bg-amber-50 hover:!text-amber-600"}`}
        title={inactive ? "Activate" : "Deactivate"}
        aria-label={inactive ? "Activate" : "Deactivate"}
      >
        <Power size={13} />
      </button>
      <button type="button" onClick={onRemove} disabled={busy} className={iconBtn("danger")} title={removeLabel} aria-label={removeLabel}>
        <Ban size={13} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Addresses                                                           */
/* ------------------------------------------------------------------ */

export type AddressRow = {
  id: string;
  address: string;
  status: string;
  isDefault: boolean;
};

export function AddressesCard({
  addresses,
  busy,
  onSave,
  onToggle,
  onSetDefault,
  onRemove,
  removeLabel,
  emptyHint,
}: {
  addresses: AddressRow[];
  busy: boolean;
  onSave: (address: string, editId: string | null, isDefault: boolean) => Promise<SaveResult>;
  onToggle: (id: string) => void;
  onSetDefault: (id: string) => void;
  onRemove: (id: string) => void;
  removeLabel: string;
  emptyHint: string;
}) {
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setEditId(null);
    setText("");
    setIsDefault(false);
    setError(null);
    setOpen(true);
  };
  const openEdit = (a: AddressRow) => {
    setEditId(a.id);
    setText(a.address);
    setIsDefault(a.isDefault);
    setError(null);
    setOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const txt = text.trim();
    if (!txt) return setError("Address is required.");
    setError(null);
    setSaving(true);
    try {
      const res = await onSave(txt, editId, isDefault);
      if (res.success) setOpen(false);
      else setError(res.error || "Failed to save address.");
    } finally {
      setSaving(false);
    }
  };

  const active = addresses.filter((a) => a.status === "Active").length;

  return (
    <Card
      icon={MapPin}
      tone="emerald"
      title={
        <span className="inline-flex items-center gap-1.5">
          Addresses
          {addresses.length > 0 && <Badge tone="emerald">{active} / {addresses.length} active</Badge>}
        </span>
      }
      description="Billing and delivery addresses"
      actions={
        !open && (
          <button type="button" onClick={openAdd} className={buttonClass("secondary", "sm")}>
            <MapPin size={12} /> Add Address
          </button>
        )
      }
      bodyClassName="p-0"
    >
      {open && (
        <form onSubmit={submit} className="space-y-3 border-b border-indigo-100 bg-indigo-50/30 px-4 py-3">
          <p className="text-xs font-semibold text-indigo-700">{editId ? "Edit address" : "New address"}</p>
          <FormError message={error} />
          <Field label="Address" required>
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Full address..." className={`${textareaClass} resize-y`} />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {!editId ? (
              <label className="inline-flex cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-600">
                <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} className={checkboxClass} />
                Set as default address
              </label>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "md")}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={buttonClass("primary", "md")}>
                {saving && <Loader2 size={14} className="animate-spin" />}
                Save Address
              </button>
            </div>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        !open && <EmptyState icon={MapPin} tone="emerald" title="No addresses yet" description={emptyHint} />
      ) : (
        <ul className="divide-y divide-slate-100">
          {addresses.map((a) => {
            const inactive = a.status !== "Active";
            const editing = open && editId === a.id;
            return (
              <li
                key={a.id}
                className={`flex items-start gap-3 px-4 py-2.5 transition-colors ${editing ? "bg-indigo-50/60" : "hover:bg-slate-50/70"}`}
              >
                <span
                  className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${
                    a.isDefault ? "bg-indigo-50 text-indigo-600 ring-indigo-600/15" : "bg-slate-50 text-slate-400 ring-slate-500/10"
                  }`}
                >
                  <MapPin size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`whitespace-pre-wrap text-[13px] leading-snug ${inactive ? "text-slate-500" : "text-slate-800"}`}>{a.address}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {a.isDefault && <Badge tone="indigo" icon={Star}>Default</Badge>}
                    <StatusBadge status={a.status} />
                  </div>
                </div>
                <RowActions
                  busy={busy}
                  inactive={inactive}
                  isDefault={a.isDefault}
                  onEdit={() => openEdit(a)}
                  onSetDefault={() => onSetDefault(a.id)}
                  onToggle={() => onToggle(a.id)}
                  onRemove={() => onRemove(a.id)}
                  removeLabel={removeLabel}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
