"use client";
import { workOrderHref } from "@/lib/work-order-url";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Download, Eye, FileText, FileImage, File as FileIcon, FolderOpen, Loader2, SearchX, Trash2, Upload } from "lucide-react";
import { Badge, EmptyState, StatusBadge, buttonClass, iconButtonDangerClass } from "@/components/form-ui";
import { SearchBar } from "@/components/purchasing/DocListParts";
import { customConfirm } from "@/lib/customConfirm";
import { createFileProfile, deleteFileProfileAction } from "../../actions";
import { FILE_CATEGORY_BASE, FileCategoryBreadcrumb, formatBytes } from "../../components/file-category-shared";

type FileRow = { id: string; fileName: string; fileType: string; fileSize: number; fileUrl: string; workOrderNo: string | null; createdAt: string };

const iconFor = (type: string) => (type.startsWith("image/") ? FileImage : type.includes("pdf") || type.startsWith("text/") ? FileText : FileIcon);
const fmtDateTime = (v: string) =>
  new Date(v).toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function FileLibrary({ category, files }: { category: { id: string; name: string; status: string }; files: FileRow[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const canUpload = category.status === "Active";

  const q = search.trim().toLowerCase();
  const visible = files.filter((f) => !q || f.fileName.toLowerCase().includes(q) || (f.workOrderNo ?? "").toLowerCase().includes(q));
  const onWo = files.filter((f) => f.workOrderNo).length;

  const upload = async (list: FileList | File[]) => {
    const picked = Array.from(list);
    if (!picked.length || !canUpload) return;
    let ok = 0;
    for (const file of picked) {
      setUploading(file.name);
      try {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.url) throw new Error(json?.error || `Failed to upload ${file.name}`);
        const saved = await createFileProfile({
          fileCategoryId: category.id,
          fileName: file.name,
          fileType: file.type || "application/octet-stream",
          fileSize: file.size,
          fileUrl: json.url,
        });
        if (!saved.success) throw new Error(saved.error || `Failed to save ${file.name}`);
        ok += 1;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Failed to upload ${file.name}`);
      }
    }
    setUploading(null);
    if (inputRef.current) inputRef.current.value = "";
    if (ok) {
      toast.success(`${ok} file${ok === 1 ? "" : "s"} uploaded.`);
      router.refresh();
    }
  };

  const remove = async (f: FileRow) => {
    if (!(await customConfirm(`Remove "${f.fileName}" from ${category.name}?`))) return;
    setBusyId(f.id);
    const res = await deleteFileProfileAction(f.id, category.id);
    setBusyId(null);
    if (!res.success) return toast.error(res.error || "Failed to remove file.");
    toast.success("File removed.");
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 sm:inline-flex">
            <FolderOpen size={18} />
          </span>
          <div className="min-w-0">
            <FileCategoryBreadcrumb current="Files" middle={{ label: category.name, href: category.status === "Void" ? `${FILE_CATEGORY_BASE}/${category.id}/files` : `${FILE_CATEGORY_BASE}/${category.id}` }} />
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold leading-tight text-slate-900">{category.name}</h1>
              <StatusBadge status={category.status} tone={category.status === "Void" ? "rose" : undefined} />
            </div>
            <p className="text-xs text-slate-500">
              {files.length} file{files.length === 1 ? "" : "s"} · {onWo} attached to Work Orders
            </p>
          </div>
        </div>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={!canUpload || !!uploading} className={buttonClass("primary", "md")}>
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
          Upload files
        </button>
        <input ref={inputRef} type="file" multiple className="sr-only" onChange={(e) => e.target.files && upload(e.target.files)} />
      </div>

      {canUpload ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void upload(e.dataTransfer.files);
          }}
          className={`flex items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-4 text-xs transition-colors ${
            dragging ? "border-indigo-400 bg-indigo-50 text-indigo-700" : "border-slate-300 bg-white text-slate-500"
          }`}
        >
          {uploading ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Uploading {uploading}…
            </>
          ) : (
            <>
              <Upload size={14} /> Drop files here, or use Upload files
            </>
          )}
        </div>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 ring-1 ring-inset ring-amber-600/15">
          This category is {category.status}, so it can&apos;t receive new files. Existing files stay available.
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <SearchBar value={search} onChange={setSearch} placeholder="Search by file name or WO No..." refreshing={false} hasFilters={q !== ""} onClear={() => setSearch("")} />
        {visible.length === 0 ? (
          q ? (
            <EmptyState icon={SearchX} tone="slate" title="No files match this search" />
          ) : (
            <EmptyState icon={FolderOpen} title="No files in this category yet." description="Files uploaded here, or on a Work Order under this category, appear in this list." />
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">File</th>
                  <th className="px-3 py-2 font-medium">Work Order</th>
                  <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Size</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Uploaded</th>
                  <th className="px-4 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((f) => {
                  const Icon = iconFor(f.fileType);
                  return (
                    <tr key={f.id} className="group transition-colors hover:bg-indigo-50/40">
                      <td className="py-2 pl-4 pr-3">
                        <div className="flex min-w-0 max-w-[360px] items-center gap-2">
                          <Icon size={15} className="shrink-0 text-slate-400" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800" title={f.fileName}>{f.fileName}</p>
                            <p className="truncate text-[11px] text-slate-400">{f.fileType}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {f.workOrderNo ? (
                          <Link href={workOrderHref(f.workOrderNo, "/files")} className="font-mono text-xs font-semibold text-indigo-600 hover:underline">
                            {f.workOrderNo}
                          </Link>
                        ) : (
                          <Badge tone="slate">Library</Badge>
                        )}
                      </td>
                      <td className="hidden px-3 py-2 text-right text-xs tabular-nums text-slate-600 sm:table-cell">{formatBytes(f.fileSize)}</td>
                      <td className="hidden px-3 py-2 text-xs text-slate-500 md:table-cell">{fmtDateTime(f.createdAt)}</td>
                      <td className="px-4 py-2 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a href={f.fileUrl} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")} title="Open">
                            <Eye size={12} />
                          </a>
                          <a href={f.fileUrl} download={f.fileName} className={buttonClass("secondary", "sm")} title="Download">
                            <Download size={12} />
                          </a>
                          {!f.workOrderNo && (
                            <button type="button" onClick={() => remove(f)} disabled={busyId === f.id} className={iconButtonDangerClass} aria-label="Remove file">
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
