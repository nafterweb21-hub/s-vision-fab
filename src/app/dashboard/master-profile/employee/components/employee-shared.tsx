import Link from "next/link";

export const EMPLOYEE_BASE = "/dashboard/master-profile/employee";

// Same list as EMPLOYMENT_TYPES in lib/employees (kept here so client code doesn't import the Prisma module).
export const EMPLOYMENT_TYPE_OPTIONS = ["Citizen", "PR", "Employment Pass", "S Pass", "Work Permit"] as const;

export type EmployeeRecord = {
  id: string;
  code: string;
  name: string;
  aadharNumber: string;
  designation: string | null;
  email: string;
  mobileNo: string | null;
  gender: string | null;
  doj: string | null;
  employmentType: string | null;
  status: string;
  roleProfileId: string | null;
};

export function EmployeeBreadcrumb({ current }: { current?: string }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <Link href={EMPLOYEE_BASE} className="hover:text-slate-600">Employee Profile</Link>
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">Employee Profile</span>
      )}
    </nav>
  );
}
