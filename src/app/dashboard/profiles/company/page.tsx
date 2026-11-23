"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Ban, Building2, Globe, Mail, Pencil, Phone, Plus, Power, Printer, SearchX, ShieldCheck, Workflow } from "lucide-react";
import { Badge, EmptyState, StatusBadge, buttonClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, SearchBar, StatusTiles } from "@/components/purchasing/DocListParts";
import { customConfirm } from "@/lib/customConfirm";
import { COMPANY_BASE, CompanyBreadcrumb, logoSrc, type CompanyProfile } from "./components/company-shared";

const TABS = ["All", "Active", "Inactive", "Void"] as const;
type Tab = (typeof TABS)[number];

export default function CompanyProfilePage() {
  const [profiles, setProfiles] = useState<CompanyProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<Tab>("All");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/profiles/company");
      if (!res.ok) throw new Error("Failed to load company profiles.");
      setProfiles(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load company profiles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { All: 0, Active: 0, Inactive: 0, Void: 0 };
    for (const p of profiles) {
      if (p.status === "Void") c.Void += 1;
      else {
        c.All += 1;
        if (p.status === "Active") c.Active += 1;
        else c.Inactive += 1;
      }
    }
    return c;
  }, [profiles]);

  const q = search.trim().toLowerCase();
  const visible = profiles.filter((p) => {
    const inTab = tab === "All" ? p.status !== "Void" : tab === "Inactive" ? p.status !== "Active" && p.status !== "Void" : p.status === tab;
    if (!inTab) return false;
    if (!q) return true;
    return [p.companyName, p.gstRegistrationNo, p.rocNo, p.email, p.phoneNo].some((v) => (v || "").toLowerCase().includes(q));
  });
  const hasFilters = q !== "" || tab !== "All";
  const clearFilters = () => {
    setSearch("");
    setTab("All");
  };

  const patch = async (p: CompanyProfile, status: string, done: string) => {
    setBusyId(p.id);
    try {
      const res = await fetch(`/api/profiles/company/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to update status.");
      setProfiles((prev) => prev.map((x) => (x.id === p.id ? { ...x, status } : x)));
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (p: CompanyProfile) => {
    const next = p.status === "Active" ? "Inactive" : "Active";
    void patch(p, next, `${p.companyName} is now ${next}.`);
  };

  const voidProfile = async (p: CompanyProfile) => {
    if (!(await customConfirm(`Void ${p.companyName}? Voided companies are kept for audit and cannot be restored.`))) return;
    void patch(p, "Void", `${p.companyName} voided.`);
  };

  const addButton = (
    <Link href={`${COMPANY_BASE}/create`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Company
    </Link>
  );
  const firstLoad = loading && profiles.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <Building2 size={18} />
          </span>
          <div className="min-w-0">
            <CompanyBreadcrumb />
            <h1 className="text-lg font-semibold leading-tight text-slate-900">Company Profile</h1>
            <p className="text-xs text-slate-500">Your own companies: the letterhead, logo and footer on printouts, and purchasing rules.</p>
          </div>
        </div>
        {addButton}
      </div>

      <StatusTiles
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        count={(t) => (firstLoad ? null : counts[t])}
        label={(t) => (t === "All" ? "All companies" : t === "Void" ? "Voided" : t)}
        tone={(t) => (t === "All" ? "indigo" : t === "Active" ? "emerald" : t === "Void" ? "rose" : "slate")}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar
          value={search}
          onChange={setSearch}
          placeholder="Search by name, GST, ROC, email or phone..."
          refreshing={loading && profiles.length > 0}
          hasFilters={hasFilters}
          onClear={clearFilters}
        />

        {firstLoad ? (
          <LoadingBlock label="Loading companies..." />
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
              title="No companies match these filters"
              action={
                <button type="button" onClick={clearFilters} className={buttonClass("secondary", "md")}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState icon={Building2} title="No companies yet." description="Create your company profile to use it on printouts and purchasing." action={addButton} />
          )
        ) : (
          <div className={`grid gap-3 p-3 md:grid-cols-2 2xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
            {visible.map((p) => (
              <CompanyCard key={p.id} p={p} busy={busyId === p.id} onToggle={() => toggle(p)} onVoid={() => voidProfile(p)} />
            ))}
          </div>
        )}
      </div>

      {!error && profiles.length > 0 && (
        <p className="px-1 text-[11px] text-slate-400">
          Showing <span className="font-medium tabular-nums text-slate-600">{visible.length}</span> of{" "}
          <span className="font-medium tabular-nums text-slate-600">{profiles.length}</span> companies
        </p>
      )}
    </div>
  );
}

function CompanyCard({ p, busy, onToggle, onVoid }: { p: CompanyProfile; busy: boolean; onToggle: () => void; onVoid: () => void }) {
  const voided = p.status === "Void";
  const src = logoSrc(p.uploadUrl);
  const sez = Number(p.sezTaxRate) || 0;

  return (
    <article className={`flex min-w-0 flex-col rounded-lg border bg-white transition-colors ${voided ? "border-slate-200 opacity-70" : "border-slate-200 hover:border-indigo-200"}`}>
      <div className="flex items-start gap-3 p-3">
        <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-100 bg-slate-50">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- uploaded logo, may be a data: URI
            <img src={src} alt={`${p.companyName} logo`} className="max-h-12 max-w-[72px] object-contain" />
          ) : (
            <Building2 size={18} className="text-slate-300" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className={`truncate text-[14px] font-semibold leading-tight ${voided ? "text-slate-500 line-through" : "text-slate-900"}`} title={p.companyName}>
              {p.companyName}
            </h2>
            <StatusBadge status={p.status} tone={voided ? "rose" : undefined} />
          </div>
          <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-[12px] leading-snug text-slate-500" title={p.address}>
            {p.address}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-100 px-3 py-2.5 text-[12px]">
        <Meta label="GST Reg No" mono>{p.gstRegistrationNo}</Meta>
        <Meta label="ROC No" mono>{p.rocNo}</Meta>
        <Meta label="Phone" icon={Phone}>{p.phoneNo}</Meta>
        <Meta label="Fax" icon={Printer}>{p.faxNo}</Meta>
        <Meta label="Email" icon={Mail}>{p.email}</Meta>
        <Meta label="Website" icon={Globe}>{p.website}</Meta>
      </dl>

      <div className="flex flex-wrap gap-1 border-t border-slate-100 px-3 py-2">
        <Badge tone={p.allowPoForWo ? "indigo" : "slate"} icon={Workflow}>
          {p.allowPoForWo ? "PO for WO allowed" : "No PO for WO"}
        </Badge>
        {p.as9100RequirementNote && (
          <Badge tone="violet" icon={ShieldCheck}>
            AS9100 note
          </Badge>
        )}
        {sez > 0 && <Badge tone="amber">SEZ {sez}%</Badge>}
      </div>

      {!voided && (
        <div className="mt-auto flex items-center gap-1.5 border-t border-slate-100 bg-slate-50/50 px-3 py-2">
          <Link href={`${COMPANY_BASE}/edit/${p.id}`} className={buttonClass("secondary", "sm")}>
            <Pencil size={12} /> Edit
          </Link>
          <button type="button" onClick={onToggle} disabled={busy} className={buttonClass(p.status === "Active" ? "warn" : "success", "sm")}>
            <Power size={12} /> {p.status === "Active" ? "Deactivate" : "Activate"}
          </button>
          <button type="button" onClick={onVoid} disabled={busy} className={buttonClass("danger", "sm", "ml-auto")}>
            <Ban size={12} /> Void
          </button>
        </div>
      )}
    </article>
  );
}

function Meta({ label, icon: Icon, mono, children }: { label: string; icon?: React.ComponentType<{ size?: number; className?: string }>; mono?: boolean; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`flex min-w-0 items-center gap-1 ${children ? "text-slate-700" : "text-slate-300"} ${mono ? "font-mono" : ""}`}>
        {Icon && children ? <Icon size={11} className="shrink-0 text-slate-400" /> : null}
        <span className="truncate" title={typeof children === "string" ? children : undefined}>
          {children || "—"}
        </span>
      </dd>
    </div>
  );
}
