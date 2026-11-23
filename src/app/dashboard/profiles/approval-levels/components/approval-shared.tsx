import Link from "next/link";

export const APPROVAL_BASE = "/dashboard/profiles/approval-levels";

export const fmtMoney = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rangeLabel(min: number | null, max: number | null): string {
  if (min != null && max != null) return `${fmtMoney(min)} – ${fmtMoney(max)}`;
  if (min != null) return `${fmtMoney(min)} and above`;
  if (max != null) return `Up to ${fmtMoney(max)}`;
  return "Any amount";
}

export function ApprovalBreadcrumb({ current }: { current?: string }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <Link href={APPROVAL_BASE} className="hover:text-slate-600">Approval Level Profile</Link>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Approval Level Profile</span>
      )}
    </nav>
  );
}
