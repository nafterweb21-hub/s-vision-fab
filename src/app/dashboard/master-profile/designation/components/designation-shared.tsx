import Link from "next/link";

export const DESIGNATION_BASE = "/dashboard/master-profile/designation";

export function DesignationBreadcrumb({ current }: { current?: string }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <Link href={DESIGNATION_BASE} className="hover:text-slate-600">Designation Profile</Link>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Designation Profile</span>
      )}
    </nav>
  );
}
