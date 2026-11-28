"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** A completed, not-yet-invoiced Work Order offered on an invoice line. */
export type InvoiceWoOption = {
  workOrderNo: string;
  partId: string;
  partNo: string;
  description: string;
  quantity: number;
  unitPrice: number;
  uomId: string;
  poNo: string;
  salesOrderId: string;
  salesOrderNo: string;
  taxTypeId: string;
  taxRate: number;
};

const MAX_ROWS = 50;

function matches(o: InvoiceWoOption, q: string) {
  if (!q) return true;
  return [o.workOrderNo, o.partNo, o.poNo, o.salesOrderNo, o.description].some((v) => v?.toLowerCase().includes(q));
}

/**
 * Spreadsheet-style WO cell: type a WO No, customer PO No, SO No or part of the
 * description and pick from the customer's completed WOs. ↑/↓ move, Enter / Tab
 * pick the highlighted row, Esc closes. Typing an exact WO No, or a PO No that
 * matches a single WO, picks it on blur.
 */
export function WoCombobox({
  value,
  options,
  disabled,
  className,
  onChange,
  onPick,
}: {
  value: string;
  options: InvoiceWoOption[];
  disabled?: boolean;
  className?: string;
  onChange: (value: string) => void;
  onPick: (wo: InvoiceWoOption) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [rect, setRect] = useState<{ top: number; left: number; bottom: number } | null>(null);
  // True once the user has typed since focusing / picking. Tab and blur only
  // auto-pick then, so tabbing across an already-filled line never overwrites it.
  const dirty = useRef(false);

  const query = value.trim().toLowerCase();
  const filtered = useMemo(() => {
    // An exact WO match (e.g. the line's own saved WO) shows the full list so a
    // different WO can still be picked without clearing the cell first.
    const exact = options.find((o) => o.workOrderNo.toLowerCase() === query);
    if (exact) return [exact, ...options.filter((o) => o !== exact)].slice(0, MAX_ROWS);
    return options.filter((o) => matches(o, query)).slice(0, MAX_ROWS);
  }, [options, query]);

  const place = () => {
    const r = inputRef.current?.getBoundingClientRect();
    if (r) setRect({ top: r.top, left: r.left, bottom: r.bottom });
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const pick = (o: InvoiceWoOption) => {
    dirty.current = false;
    onPick(o);
    setOpen(false);
  };

  /** Blur / Enter on typed text without a highlighted pick: resolve an exact WO or unique PO. */
  const resolveTyped = () => {
    if (!dirty.current || !query) return;
    const byWo = options.find((o) => o.workOrderNo.toLowerCase() === query);
    if (byWo) return pick(byWo);
    const byPo = options.filter((o) => o.poNo && o.poNo.toLowerCase() === query);
    if (byPo.length === 1) pick(byPo[0]);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (open && filtered[active]) {
        e.preventDefault();
        pick(filtered[active]);
      }
    } else if (e.key === "Tab") {
      if (dirty.current && open && query && filtered[active]) pick(filtered[active]);
      else setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const showList = open && !disabled && options.length > 0 && rect;
  const below = rect ? window.innerHeight - rect.bottom > 280 || rect.top < 280 : true;

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        title={value}
        placeholder={options.length > 0 ? "WO / PO" : "WO No"}
        autoComplete="off"
        className={className}
        onChange={(e) => {
          dirty.current = true;
          setActive(0);
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          dirty.current = false;
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          resolveTyped();
        }}
        onKeyDown={onKeyDown}
      />
      {showList &&
        createPortal(
          <div
            ref={listRef}
            role="listbox"
            className="fixed z-[1000] max-h-64 w-[440px] overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-[12px] shadow-lg"
            style={below ? { top: rect.bottom + 2, left: rect.left } : { bottom: window.innerHeight - rect.top + 2, left: rect.left }}
            // Keep focus in the input so blur doesn't close the list before the click lands.
            onMouseDown={(e) => e.preventDefault()}
          >
            {filtered.length === 0 ? (
              <div className="px-3 py-2 text-slate-500">No completed, uninvoiced WO matches “{value}”.</div>
            ) : (
              filtered.map((o, i) => (
                <div
                  key={o.workOrderNo}
                  data-idx={i}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={`cursor-pointer px-3 py-1.5 ${i === active ? "bg-indigo-50" : ""}`}
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono font-semibold text-slate-900">{o.workOrderNo}</span>
                    {o.poNo && <span className="text-slate-500">PO {o.poNo}</span>}
                    {o.salesOrderNo && <span className="text-slate-400">· {o.salesOrderNo}</span>}
                    <span className="ml-auto tabular-nums text-slate-600">
                      {o.quantity} × {o.unitPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {(o.partNo || o.description) && (
                    <div className="truncate text-slate-500">
                      {o.partNo && <span className="font-medium text-slate-700">Part No: {o.partNo}</span>}
                      {o.partNo && o.description && " · "}
                      {o.description}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
