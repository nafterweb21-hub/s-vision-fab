import Link from "next/link";

export const FILE_CATEGORY_BASE = "/dashboard/master-profile/file-category";

export type FileCategoryRow = {
  id: string;
  name: string;
  remark: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  fileCount: number;
  workOrderFileCount: number;
};

export function FileCategoryBreadcrumb({ current, middle }: { current?: string; middle?: { label: string; href: string } }) {
  return (
    <nav className="mb-0.5 flex items-center gap-1 text-[11px] text-slate-400">
      <Link href="/dashboard" className="hover:text-slate-600">Dashboard</Link>
      <span>/</span>
      <span>Master Profiles</span>
      <span>/</span>
      {current ? (
        <>
          <Link href={FILE_CATEGORY_BASE} className="hover:text-slate-600">File Category Profile</Link>
          {middle && (
            <>
              <span>/</span>
              <Link href={middle.href} className="hover:text-slate-600">{middle.label}</Link>
            </>
          )}
          <span>/</span>
          <span className="text-slate-500">{current}</span>
        </>
      ) : (
        <span className="text-slate-500">File Category Profile</span>
      )}
    </nav>
  );
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
