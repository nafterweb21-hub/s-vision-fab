"use client";

import React from "react";
import { Field, checkboxClass, inputClass, textareaClass } from "@/components/form-ui";

/** Tax / registration fields shared by the customer create modal and the manage page. */
export type InfoForm = { gstin: string; roNumber: string; pan: string; placeOfSupply: string; remarks: string; isSez: boolean };
export const EMPTY_INFO: InfoForm = { gstin: "", roNumber: "", pan: "", placeOfSupply: "", remarks: "", isSez: false };

export function InfoFields({ value, onChange }: { value: InfoForm; onChange: (v: InfoForm) => void }) {
  const set = (k: Exclude<keyof InfoForm, "isSez">) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    onChange({ ...value, [k]: e.target.value });
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <Field label="GSTIN" required>
        <input type="text" required placeholder="e.g. 22AAAAA0000A1Z5" value={value.gstin} onChange={set("gstin")} className={`${inputClass} font-mono`} />
      </Field>
      <Field label="PAN">
        <input type="text" placeholder="e.g. ABCDE1234F" value={value.pan} onChange={set("pan")} className={`${inputClass} font-mono`} />
      </Field>
      <Field label="RO Number">
        <input type="text" placeholder="Enter RO Number..." value={value.roNumber} onChange={set("roNumber")} className={inputClass} />
      </Field>
      <Field label="Place of Supply">
        <input type="text" placeholder="e.g. Tamil Nadu (33)" value={value.placeOfSupply} onChange={set("placeOfSupply")} className={inputClass} />
      </Field>
      <Field label="Remarks" className="sm:col-span-2">
        <textarea rows={3} placeholder="Enter remarks..." value={value.remarks} onChange={set("remarks")} className={`${textareaClass} resize-y`} />
      </Field>
      <label className="inline-flex w-fit cursor-pointer select-none items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
        <input type="checkbox" checked={value.isSez} onChange={(e) => onChange({ ...value, isSez: e.target.checked })} className={checkboxClass} />
        Special Economic Zone (SEZ)
      </label>
    </div>
  );
}
