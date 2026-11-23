"use client";

import React, { useState } from "react";
import hotToast from "react-hot-toast";
import { updatePrintSetting } from "../actions";
import type { PrintScope, PrintSettingInput } from "@/lib/print-settings";

const SIGNATURE_MIN = 20;
const SIGNATURE_MAX = 120;
const SIGNATURE_PRESETS = [
  { label: "Small", height: 30 },
  { label: "Medium", height: 40 },
  { label: "Large", height: 60 },
  { label: "Extra Large", height: 80 },
];

export type PrintSettingSection = "signature" | "background" | "footer" | "director";
type ImageField = "signature" | "background" | "footer";

/** Which printouts read the footer image, per scope — shown as a hint. */
const FOOTER_USED_ON: Record<PrintScope, string> = {
  operations: "Delivery Order",
  purchase: "Job Work Return",
  finance: "Invoice",
};

const SIGNATURE_USED_ON: Record<PrintScope, string> = {
  operations: "Delivery Order, Certificate of Conformity",
  purchase: "Purchase Order, PO Subcon, Job Work Inward, Job Work Return",
  finance: "Invoice, Receipt",
};

const assetSrc = (url: string) => (url.startsWith("/uploads") ? `/api${url}` : url);

function Checkbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className={`w-4 h-4 rounded-sm flex items-center justify-center cursor-pointer ${checked ? "bg-emerald-500" : "border border-gray-300"}`}
        onClick={onToggle}
      >
        {checked && (
          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
      <label className="text-xs font-semibold text-gray-700 cursor-pointer" onClick={onToggle}>
        {label}
      </label>
    </div>
  );
}

function ImageUploader({
  label,
  url,
  maxSize,
  uploading,
  onUpload,
  onRemove,
}: {
  label: string;
  url: string;
  maxSize: string;
  uploading: boolean;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs font-semibold text-gray-700">{label}</label>
      <div className="flex items-start gap-4">
        <label className={`flex flex-col items-center justify-center w-36 h-32 border border-gray-200 rounded cursor-pointer transition-colors ${uploading ? "bg-gray-100" : "bg-white hover:bg-gray-50"}`}>
          <div className="flex flex-col items-center justify-center p-2 text-center">
            <svg className="w-5 h-5 mb-1 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
            </svg>
            <p className="text-[10px] text-gray-500 mb-1">{uploading ? "Uploading…" : "Click To Upload"}</p>
            <p className="text-[9px] text-gray-400">(Max Size {maxSize})</p>
            <p className="text-[9px] text-gray-400">jpg, jpeg, png</p>
          </div>
          <input
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            className="hidden"
            onChange={onUpload}
            disabled={uploading}
          />
        </label>

        {url && (
          <div className="relative w-36 h-32 border border-emerald-300 rounded p-1 flex items-center justify-center bg-white">
            <img src={assetSrc(url)} alt={label} className="max-w-full max-h-full object-contain" />
            <button
              type="button"
              onClick={onRemove}
              className="absolute -top-2 -right-2 bg-emerald-500 text-white rounded-full p-0.5 hover:bg-emerald-600 transition-colors"
              title="Remove image"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function SectionCard({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-md shadow-sm border border-gray-100">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
        <div className="inline-block border border-gray-200 rounded px-4 py-2 text-xs font-semibold text-gray-600">
          {title}
        </div>
        {hint && <span className="text-[11px] text-gray-400">Used on: {hint}</span>}
      </div>
      <div className="p-6 space-y-6">{children}</div>
    </div>
  );
}

export default function PrintSettingsForm({
  scope,
  title,
  description,
  sections,
  initial,
}: {
  scope: PrintScope;
  title: string;
  description: string;
  sections: PrintSettingSection[];
  initial: PrintSettingInput;
}) {
  const [form, setForm] = useState<PrintSettingInput>(initial);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<ImageField | null>(null);

  const set = <K extends keyof PrintSettingInput>(key: K, value: PrintSettingInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const urlKey: Record<ImageField, "signatureUrl" | "invoiceBackgroundUrl" | "invoiceFooterUrl"> = {
    signature: "signatureUrl",
    background: "invoiceBackgroundUrl",
    footer: "invoiceFooterUrl",
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, field: ImageField) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(field);
    try {
      const data = new FormData();
      data.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: data });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed");
      set(urlKey[field], json.url);
    } catch (err) {
      hotToast.error(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingField(null);
      e.target.value = "";
    }
  };

  const uploaderProps = (field: ImageField) => ({
    url: form[urlKey[field]],
    uploading: uploadingField === field,
    onUpload: (e: React.ChangeEvent<HTMLInputElement>) => handleUpload(e, field),
    onRemove: () => set(urlKey[field], ""),
  });

  const handleSave = async () => {
    if (form.enableDirectorName && !form.directorName.trim()) {
      hotToast.error("Enter the director name or untick the checkbox.");
      return;
    }
    setSaving(true);
    const res = await updatePrintSetting(scope, form);
    if (res.success) hotToast.success("Settings saved successfully.");
    else hotToast.error(res.error || "Failed to save settings.");
    setSaving(false);
  };

  const has = (s: PrintSettingSection) => sections.includes(s);
  const { signatureHeight } = form;

  return (
    <div className="min-h-screen bg-gray-50 p-6 font-sans">
      <div className="max-w-4xl space-y-6">
        <div>
          <h2 className="text-sm font-semibold text-gray-600">{title}</h2>
          <p className="text-xs text-gray-400 mt-1">{description}</p>
        </div>

        {has("signature") && (
          <SectionCard title="Signature Setting" hint={SIGNATURE_USED_ON[scope]}>
            <Checkbox
              checked={form.enableSignature}
              onToggle={() => set("enableSignature", !form.enableSignature)}
              label="Enable Digital Signature"
            />
            <ImageUploader label="Signature image" maxSize="500 x 150" {...uploaderProps("signature")} />

            <div className="flex flex-col gap-2">
              <label className="text-xs font-semibold text-gray-700">Signature size on printouts</label>
              <div className="flex flex-wrap items-center gap-2">
                {SIGNATURE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => set("signatureHeight", p.height)}
                    className={`px-3 py-1 rounded border text-xs font-semibold transition-colors ${
                      signatureHeight === p.height
                        ? "bg-emerald-500 border-emerald-500 text-white"
                        : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {p.label} <span className="font-normal opacity-75">({p.height}px)</span>
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 max-w-md">
                <button
                  type="button"
                  onClick={() => set("signatureHeight", Math.max(SIGNATURE_MIN, signatureHeight - 5))}
                  className="w-6 h-6 rounded border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm leading-none"
                  title="Decrease size"
                >
                  −
                </button>
                <input
                  type="range"
                  min={SIGNATURE_MIN}
                  max={SIGNATURE_MAX}
                  step={1}
                  value={signatureHeight}
                  onChange={(e) => set("signatureHeight", Number(e.target.value))}
                  className="flex-1 accent-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => set("signatureHeight", Math.min(SIGNATURE_MAX, signatureHeight + 5))}
                  className="w-6 h-6 rounded border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm leading-none"
                  title="Increase size"
                >
                  +
                </button>
                <span className="text-xs text-gray-600 w-12 text-right">{signatureHeight}px</span>
              </div>
              {form.signatureUrl && (
                <div className="flex flex-col gap-1">
                  <p className="text-[10px] text-gray-400">Preview (actual print height)</p>
                  <div className="inline-flex flex-col items-center self-start border border-dashed border-gray-200 rounded px-6 pt-3 pb-2 bg-white">
                    <img
                      src={assetSrc(form.signatureUrl)}
                      alt="Signature preview"
                      style={{ maxHeight: `${signatureHeight}px`, height: `${signatureHeight}px`, width: "auto" }}
                    />
                    <div className="border-t border-gray-400 w-40 mt-1 pt-1 text-center text-[10px] text-gray-500">
                      Authorised Signature
                    </div>
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        )}

        {(has("background") || has("footer")) && (
          <SectionCard title="Page Images">
            {has("background") && (
              <>
                <Checkbox
                  checked={form.enableInvoiceBackground}
                  onToggle={() => set("enableInvoiceBackground", !form.enableInvoiceBackground)}
                  label="Enable Invoice Background Image"
                />
                <ImageUploader label="Invoice background image" maxSize="1400 x 1400" {...uploaderProps("background")} />
              </>
            )}
            {has("footer") && (
              <>
                <Checkbox
                  checked={form.enableInvoiceFooter}
                  onToggle={() => set("enableInvoiceFooter", !form.enableInvoiceFooter)}
                  label={`Enable Footer Image (${FOOTER_USED_ON[scope]})`}
                />
                <ImageUploader label="Footer image" maxSize="1400 x 200" {...uploaderProps("footer")} />
              </>
            )}
          </SectionCard>
        )}

        {has("director") && (
          <SectionCard title="Director Name" hint="Invoice">
            <Checkbox
              checked={form.enableDirectorName}
              onToggle={() => set("enableDirectorName", !form.enableDirectorName)}
              label="Show Director Name on Invoice"
            />
            <div className="flex flex-col gap-2 max-w-sm">
              <label className="text-xs font-semibold text-gray-700">Director name</label>
              <input
                type="text"
                value={form.directorName}
                onChange={(e) => set("directorName", e.target.value)}
                placeholder="e.g. R. Kumar"
                className="border border-gray-200 rounded px-3 py-2 text-xs text-gray-700 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </SectionCard>
        )}

        <div className="flex justify-center pb-8">
          <button
            onClick={handleSave}
            disabled={saving || !!uploadingField}
            className="flex items-center gap-2 bg-emerald-600 text-white px-8 py-2 rounded font-semibold text-xs hover:bg-emerald-700 transition-colors disabled:opacity-50"
          >
            {saving && <div className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
