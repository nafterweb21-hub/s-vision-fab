"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { buttonClass } from "@/components/form-ui";

/** Picture of the material, uploaded via /api/upload. Shown on PO / PR printouts. */
export function MaterialImageField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > 5 * 1024 * 1024) return setError("Image must be 5 MB or smaller.");
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.url) throw new Error(json?.error || "Upload failed.");
      onChange(json.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void upload(f);
        }}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void upload(e.dataTransfer.files?.[0]);
        }}
        className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-dashed transition-colors ${
          dragging ? "border-indigo-400 bg-indigo-50" : value ? "border-slate-200 bg-white hover:border-indigo-300" : "border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40"
        }`}
        aria-label={value ? "Change image" : "Upload image"}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Material" className="h-full w-full object-contain p-2" />
        ) : (
          <span className="flex flex-col items-center gap-1.5 text-slate-400">
            <ImagePlus size={22} />
            <span className="text-xs font-medium text-slate-600">Click or drop an image</span>
            <span className="text-[11px]">JPG / PNG, up to 5 MB</span>
          </span>
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 size={18} className="animate-spin text-indigo-600" />
          </span>
        )}
      </button>
      {value && (
        <div className="flex gap-1.5">
          <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className={buttonClass("secondary", "sm")}>
            <Upload size={12} /> Change
          </button>
          <button type="button" disabled={uploading} onClick={() => onChange("")} className={buttonClass("danger", "sm")}>
            <Trash2 size={12} /> Remove
          </button>
        </div>
      )}
      {error && <p className="text-[11px] font-medium text-rose-600">{error}</p>}
    </div>
  );
}
