"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getNextDocumentNoPartsAction } from "@/lib/document-numbering.actions";
import { inputClass } from "./classes";

/** The next document number split around its sequence (from getNextDocumentNoParts). */
export interface DocumentNoParts {
  head: string;
  sequence: number;
  sequenceLength: number;
  tail: string;
}

const fixedPartClass =
  "flex h-8 shrink-0 items-center whitespace-nowrap rounded-md border border-slate-200 bg-slate-100 px-2.5 font-mono text-[13px] text-slate-600";

export function padSequence(value: string | number, length: number): string {
  return String(Number(value)).padStart(length, "0");
}

/**
 * Fixed prefix | editable sequence | fixed suffix, for a document that has not
 * been saved yet. The fixed parts come from Admin → Document Numbering.
 */
export function DocumentNoInput({
  parts,
  value,
  onChange,
  label = "Document number",
}: {
  parts: DocumentNoParts;
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <div className="flex gap-1">
      {parts.head && (
        <span className={fixedPartClass} title="Prefix (set under Admin → Document Numbering)">
          {parts.head}
        </span>
      )}
      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        onBlur={() => {
          if (value) onChange(padSequence(value, parts.sequenceLength));
        }}
        className={`${inputClass} !w-auto min-w-0 flex-1 font-mono`}
        aria-label={label}
      />
      {parts.tail && <span className={fixedPartClass}>{parts.tail}</span>}
    </div>
  );
}

/**
 * What to send on create. `sequence` is set only when the user changed the
 * suggestion; otherwise the server takes the next free number (and skips one a
 * concurrent save just took).
 */
export function resolveDocumentSequence(
  parts: DocumentNoParts | null,
  input: string,
): { sequence?: number; error?: string } {
  if (!parts) return {};
  const seq = input.trim();
  if (!/^\d+$/.test(seq) || Number(seq) < 1) {
    return { error: "The document number must be a whole number of 1 or more." };
  }
  return Number(seq) === parts.sequence ? {} : { sequence: Number(seq) };
}

export interface NextDocumentNo {
  /** True once the suggestion has loaded for the current company: show the editable field. */
  active: boolean;
  parts: DocumentNoParts | null;
  value: string;
  setValue: (value: string) => void;
  /** Validates the typed number. Spread `docSequence` into the create body; it is
   *  absent when the user kept the suggestion. */
  resolve: () => { error?: string; docSequence?: number };
}

/**
 * Loads the next number for a create form (re-loading when the company changes)
 * and holds the user's edit. Pass `enabled = false` when editing an existing
 * document. `companyId` is ignored by globally-numbered types.
 */
export function useNextDocumentNo(docType: string, companyId: string | null | undefined, enabled: boolean): NextDocumentNo {
  const [loaded, setLoaded] = useState<{ key: string; parts: DocumentNoParts } | null>(null);
  const [value, setValue] = useState("");
  const key = `${docType}:${companyId ?? ""}`;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getNextDocumentNoPartsAction(docType, companyId ?? null).then((parts) => {
      if (cancelled || !parts) return;
      setLoaded({ key, parts });
      setValue(padSequence(parts.sequence, parts.sequenceLength));
    });
    return () => {
      cancelled = true;
    };
  }, [docType, companyId, enabled, key]);

  const parts = enabled && loaded?.key === key ? loaded.parts : null;
  return {
    active: parts !== null,
    parts,
    value,
    setValue,
    resolve: () => {
      const { error, sequence } = resolveDocumentSequence(parts, value);
      return error ? { error } : sequence ? { docSequence: sequence } : {};
    },
  };
}

/** The editable number while creating; `fallback` (usually the read-only number) otherwise. */
export function DocumentNoField({ docNo, fallback, label }: { docNo: NextDocumentNo; fallback: ReactNode; label?: string }) {
  if (!docNo.active || !docNo.parts) return <>{fallback}</>;
  return <DocumentNoInput parts={docNo.parts} value={docNo.value} onChange={docNo.setValue} label={label} />;
}
