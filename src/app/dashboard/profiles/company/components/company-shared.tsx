import Link from "next/link";

export const COMPANY_BASE = "/dashboard/profiles/company";

export type CompanyProfile = {
  id: string;
  companyName: string;
  address: string;
  phoneNo: string;
  faxNo: string;
  email: string | null;
  website: string | null;
  rocNo: string | null;
  msmeNo: string | null;
  gstRegistrationNo: string;
  uploadUrl: string;
  logoName: string;
  footerName: string;
  allowPoForWo: boolean;
  as9100RequirementNote: boolean;
  sezTaxRate: number | string;
  status: string;
};

/** Upload URLs are `/api/uploads/...` or a data: URI; very old rows stored `/uploads/...`. */
export function logoSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.startsWith("/uploads") ? `/api${url}` : url;
}

export function CompanyBreadcrumb({ current }: { current?: string }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <Link href={COMPANY_BASE} className="hover:text-slate-600">Company Profile</Link>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Company Profile</span>
      )}
    </nav>
  );
}
