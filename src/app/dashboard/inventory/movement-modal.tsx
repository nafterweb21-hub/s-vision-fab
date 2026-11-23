"use client";

import React, { useState, useEffect } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { Badge, EmptyState, type Tone } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock, fmtDate } from "@/components/purchasing/DocListParts";

type MovementDetail = {
  id: string;
  transactionType: "GR" | "RTN" | "PO";
  transactionNo: string;
  transactionDate: string;
  supplier: string;
  workOrderNo: string;
  customer: string;
  poUom: string;
  poQty: number;
  conversion: number;
  internalUom: string;
  internalQty: number;
  inOut: "In" | "Out";
  unitPrice: number;
  amountPoCurrency: number;
  amountSgd: number;
  deliveryDate: string;
  invoiceNo: string;
  receiveStatus: string;
};

const TYPE_TONE: Record<MovementDetail["transactionType"], Tone> = { GR: "emerald", RTN: "rose", PO: "sky" };
const num = (n: number, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

export default function MovementModal({
  materialId,
  description,
  onClose,
}: {
  materialId: string;
  description: string;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<MovementDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchMovement() {
      try {
        const res = await fetch(`/api/inventory/movement?materialId=${materialId}`);
        if (!res.ok) throw new Error("Failed to load movement details");
        setRows(await res.json());
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load movement details");
      } finally {
        setLoading(false);
      }
    }
    fetchMovement();
  }, [materialId]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const totalIn = rows.filter((r) => r.inOut === "In" && r.transactionType !== "PO").reduce((s, r) => s + r.internalQty, 0);
  const totalOut = rows.filter((r) => r.inOut === "Out").reduce((s, r) => s + r.internalQty, 0);
  const uom = rows.find((r) => r.internalUom)?.internalUom ?? "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="movement-title">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <h3 id="movement-title" className="text-sm font-semibold text-slate-900">Material movements</h3>
            <p className="truncate text-xs text-slate-500" title={description}>{description}</p>
          </div>
          <div className="flex items-center gap-3">
            {!loading && rows.length > 0 && (
              <div className="hidden items-center gap-3 text-[11px] text-slate-500 sm:flex">
                <span>
                  In <span className="font-semibold tabular-nums text-emerald-700">{num(totalIn)}</span>
                </span>
                <span>
                  Out <span className="font-semibold tabular-nums text-rose-600">{num(totalOut)}</span>
                </span>
                {uom && <span className="uppercase text-slate-400">{uom}</span>}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {loading ? (
            <LoadingBlock label="Loading movements..." />
          ) : error ? (
            <ErrorBlock message={error} />
          ) : rows.length === 0 ? (
            <EmptyState icon={ArrowLeftRight} tone="slate" title="No movements for this material" description="POs, goods receipts and returns will show up here." />
          ) : (
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  <th className="py-2 pl-4 pr-3 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Trans No</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">Supplier</th>
                  <th className="hidden px-3 py-2 font-medium lg:table-cell">Customer</th>
                  <th className="hidden px-3 py-2 font-medium md:table-cell">WO No</th>
                  <th className="px-3 py-2 font-medium">In/Out</th>
                  <th className="hidden px-3 py-2 text-right font-medium lg:table-cell">PO Qty</th>
                  <th className="px-3 py-2 text-right font-medium">Internal Qty</th>
                  <th className="hidden px-3 py-2 text-right font-medium lg:table-cell">Unit Price</th>
                  <th className="px-4 py-2 text-right font-medium">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-indigo-50/40">
                    <td className="py-2 pl-4 pr-3">
                      <Badge tone={TYPE_TONE[r.transactionType] ?? "slate"}>{r.transactionType}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-semibold text-slate-800">{r.transactionNo || "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">{fmtDate(r.transactionDate)}</td>
                    <td className="hidden max-w-[160px] truncate px-3 py-2 text-slate-600 md:table-cell" title={r.supplier}>{r.supplier || "—"}</td>
                    <td className="hidden max-w-[140px] truncate px-3 py-2 text-slate-600 lg:table-cell" title={r.customer}>{r.customer || "—"}</td>
                    <td className="hidden whitespace-nowrap px-3 py-2 font-mono text-xs text-slate-600 md:table-cell">{r.workOrderNo || "—"}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs font-semibold ${r.inOut === "In" ? "text-emerald-700" : "text-rose-600"}`}>{r.inOut}</span>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600 lg:table-cell">
                      {num(r.poQty)} <span className="text-[10px] uppercase text-slate-400">{r.poUom}</span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums font-medium text-slate-900">
                      {num(r.internalQty)} <span className="text-[10px] font-normal uppercase text-slate-400">{r.internalUom}</span>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600 lg:table-cell">{num(r.unitPrice, 4)}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-slate-800">{num(r.amountSgd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
