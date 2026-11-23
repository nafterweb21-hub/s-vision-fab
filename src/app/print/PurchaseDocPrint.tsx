import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { getPrintSetting } from "@/lib/print-settings";
import PrintToolbar from "@/app/print/PrintToolbar";
import type { PrintDocumentKey } from "@/lib/print-documents";

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  const dt = new Date(d);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(dt.getDate()).padStart(2, "0")}-${m[dt.getMonth()]}-${dt.getFullYear()}`;
}

export const fmtQty = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 3 });
export const fmtMoney = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const uploadSrc = (url: string) => (url.startsWith("/uploads") ? `/api${url}` : url);

export type PrintColumn = { label: string; width: string; align?: "left" | "right" | "center" };

/**
 * Shared A4 layout for supplier-facing purchasing documents (Goods Receive,
 * Goods Return): company header, supplier block, document info block, an item
 * table and a signature footer pinned to the bottom of every sheet.
 */
export default async function PurchaseDocPrint({
  doc,
  id,
  toolbarLabel,
  title,
  subtitle,
  isVoid,
  supplierId,
  supplierName,
  info,
  columns,
  rows,
  totalRows,
  remark,
  leftSignature,
}: {
  doc: PrintDocumentKey;
  id: string;
  toolbarLabel: string;
  title: string;
  subtitle?: string;
  isVoid: boolean;
  supplierId: string;
  supplierName: string;
  info: [label: string, value: ReactNode][];
  columns: PrintColumn[];
  rows: ReactNode[][];
  /** Rows appended under the items: label spans `labelSpan` columns, value spans the rest. */
  totalRows: { label: string; value: ReactNode; labelSpan: number }[];
  remark?: string | null;
  leftSignature: string;
}) {
  const [supplier, company, settings] = await Promise.all([
    prisma.supplierProfile.findUnique({
      where: { id: supplierId },
      include: { addresses: true, contactPersons: true },
    }),
    prisma.companyProfile.findFirst({ where: { status: "Active" } }),
    getPrintSetting("purchase"),
  ]);

  const companyName = company?.companyName || "Vision Fab Private Limited";
  const supplierAddress =
    supplier?.addresses?.find((a) => a.isDefault)?.address || supplier?.addresses?.[0]?.address || "";

  const footerImageUrl =
    settings?.enableInvoiceFooter && settings?.invoiceFooterUrl ? uploadSrc(settings.invoiceFooterUrl) : null;

  const footer = (
    <>
      <div className="footer-box">
        <div className="signature-box">
          <div className="signature-line">{leftSignature}</div>
        </div>
        <div className="signature-box">
          {settings?.enableSignature && settings?.signatureUrl && (
            <img
              src={uploadSrc(settings.signatureUrl)}
              alt="Signature"
              style={{ maxHeight: `${settings.signatureHeight ?? 40}px`, margin: "0 auto 4px auto" }}
            />
          )}
          <div className="signature-line">Authorised Signatory — For {companyName}</div>
        </div>
      </div>
      {footerImageUrl && (
        <div style={{ marginTop: "12px", textAlign: "center", width: "100%" }}>
          <img
            src={footerImageUrl}
            alt="Footer"
            style={{ maxWidth: "100%", height: "auto", maxHeight: "150px", display: "block", margin: "0 auto" }}
          />
        </div>
      )}
    </>
  );

  const alignClass = (c: PrintColumn) => (c.align === "left" ? "text-left" : c.align === "right" ? "text-right" : "");

  return (
    <>
      <style>{`
        @page { size: A4; margin: 0; }
        body { margin: 0; padding: 0; background: #fff; color: #111; font-family: var(--print-font); }
        .page { width: 210mm; min-height: 297mm; padding: 12mm 12mm; box-sizing: border-box; position: relative; }
        @media screen {
          body { background: #f1f1f1; }
          .page { box-shadow: 0 2px 12px rgba(0,0,0,0.08); margin: 12px auto; background: #fff; }
        }

        .print-layout { width: 100%; border-collapse: collapse; }
        .print-layout > thead > tr > td,
        .print-layout > tfoot > tr > td,
        .print-layout > tbody > tr > td { padding: 0; vertical-align: top; }
        @media print {
          @page { size: A4; margin: 12mm; }
          .page { width: auto; min-height: 0; padding: 0; }
          .items-table tr { break-inside: avoid; }
        }

        .header { display: flex; justify-content: space-between; margin-bottom: 5mm; }
        .header-left { width: 40%; }
        .header-left img { max-width: 100%; height: auto; max-height: 60px; }
        .tagline { font-size: 11px; font-weight: 600; margin-top: 2px; }
        .header-right { width: 55%; text-align: left; }
        .company-name { color: #d00000; font-size: 20px; font-weight: bold; margin-bottom: 4px; }
        .company-details { font-size: 10px; line-height: 1.3; font-weight: 500; }

        .main-box { border: 1.5px solid #63a0d4; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
        .title-bar { text-align: center; padding: 4px 8px; border-bottom: 1.5px solid #63a0d4; }
        .title-bar .doc-title { color: #0070c0; font-size: 16px; font-weight: bold; }
        .title-bar .doc-subtitle { font-size: 9px; font-weight: 600; }
        .void-mark { color: #d00000; font-weight: bold; font-size: 12px; }

        .info-grid { display: grid; grid-template-columns: 50% 50%; border-bottom: 1.5px solid #63a0d4; }
        .info-left { border-right: 1.5px solid #63a0d4; }
        .info-left-header { text-align: center; font-size: 10px; font-weight: bold; border-bottom: 1px solid #63a0d4; padding: 2px; }
        .info-table { width: 100%; border-collapse: collapse; font-size: 10px; }
        .info-table td { padding: 3px 6px; vertical-align: top; font-weight: 600; }
        .info-table td:first-child { font-weight: bold; width: 90px; }

        .items-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10px; }
        .items-table th { background: #e6f2ff; border-bottom: 1.5px solid #63a0d4; border-right: 1.5px solid #63a0d4; padding: 4px; font-weight: bold; }
        .items-table th:last-child { border-right: none; }
        .items-table td { border-right: 1.5px solid #63a0d4; padding: 4px; vertical-align: top; font-weight: 600; }
        .items-table td:last-child { border-right: none; }
        .items-table .text-left { text-align: left; }
        .items-table .text-right { text-align: right; }
        .items-table tbody tr td { border-bottom: 1px solid #e1e1e1; }
        .items-table tbody tr.total-row td { border-top: 1.5px solid #63a0d4; border-bottom: none; font-weight: bold; background: #e6f2ff; }

        .remark { font-size: 10px; padding: 4px 8px; border-top: 1.5px solid #63a0d4; white-space: pre-line; }
        .footer-box { margin-top: 20px; font-size: 10px; padding: 10px; border: 1.5px solid #63a0d4; display: flex; justify-content: space-between; min-height: 80px; }
        .signature-box { width: 45%; text-align: center; display: flex; flex-direction: column; justify-content: flex-end; }
        .signature-line { border-top: 1px solid #000; width: 80%; margin: 0 auto; padding-top: 4px; font-weight: bold; }

        /* Footer pinned to the bottom of the sheet. The tfoot holds an invisible copy of it
           that reserves the same height on every page, so content never runs underneath. */
        .footer-spacer { visibility: hidden; }
        .page-footer { position: absolute; left: 12mm; right: 12mm; bottom: 12mm; }
        @media print { .page-footer { position: fixed; left: 0; right: 0; bottom: 0; } }
      `}</style>

      <PrintToolbar doc={doc} id={id} label={toolbarLabel} />

      <div className="page">
        <table className="print-layout">
          <thead>
            <tr>
              <td>
                <div className="header">
                  <div className="header-left">
                    <img src={company?.uploadUrl ? uploadSrc(company.uploadUrl) : "/logo.jpg"} alt="Logo" />
                    <div className="tagline">Your Engineering & Innovative Solution</div>
                  </div>
                  <div className="header-right">
                    <div className="company-name">{companyName}</div>
                    <div className="company-details">
                      <div>{company?.address || ""}</div>
                      <div>T(91) {company?.phoneNo || ""}</div>
                      <div>E mail.: {company?.email || ""}</div>
                    </div>
                  </div>
                </div>
                <div style={{ borderBottom: "2px solid #000", marginBottom: "4px" }}></div>
              </td>
            </tr>
          </thead>

          <tfoot>
            <tr>
              <td>
                <div className="footer-spacer" aria-hidden="true">{footer}</div>
              </td>
            </tr>
          </tfoot>

          <tbody>
            <tr>
              <td>
                <div className="main-box">
                  <div className="title-bar">
                    <div className="doc-title">{title}</div>
                    {subtitle && <div className="doc-subtitle">{subtitle}</div>}
                    {isVoid && <div className="void-mark">VOID</div>}
                  </div>

                  <div className="info-grid">
                    <div className="info-left">
                      <div className="info-left-header">Supplier</div>
                      <table className="info-table">
                        <tbody>
                          <tr>
                            <td>M/S</td>
                            <td className="dyn">{supplier?.supplierName || supplierName}</td>
                          </tr>
                          <tr>
                            <td>Address</td>
                            <td className="dyn" style={{ whiteSpace: "pre-line" }}>{supplierAddress}</td>
                          </tr>
                          {supplier?.supplierCode && (
                            <tr>
                              <td>Supplier Code</td>
                              <td className="dyn">{supplier.supplierCode}</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <table className="info-table">
                        <tbody>
                          {info.map(([label, value], i) => (
                            <tr key={label}>
                              <td>{label}</td>
                              <td className="dyn" style={i === 0 ? { fontWeight: "bold" } : undefined}>
                                {value || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <table className="items-table">
                    <thead>
                      <tr>
                        {columns.map((c) => (
                          <th key={c.label} style={{ width: c.width }}>{c.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.length === 0 ? (
                        <tr>
                          <td colSpan={columns.length} style={{ height: "40px" }}></td>
                        </tr>
                      ) : (
                        rows.map((cells, r) => (
                          <tr key={r}>
                            {cells.map((cell, c) => (
                              <td key={c} className={`${alignClass(columns[c])} ${c === 0 ? "" : "dyn"}`}>{cell}</td>
                            ))}
                          </tr>
                        ))
                      )}
                      {totalRows.map((t) => (
                        <tr key={t.label} className="total-row">
                          <td colSpan={t.labelSpan} className="text-right">{t.label}</td>
                          <td colSpan={columns.length - t.labelSpan} className="text-left">{t.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {remark && (
                    <div className="remark">
                      <strong>Remark:</strong> <span className="dyn">{remark}</span>
                    </div>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Screen: pinned to the bottom of the page. Print: fixed to the bottom of every sheet. */}
        <div className="page-footer">{footer}</div>
      </div>
    </>
  );
}

/** "12 KG + 4 PCS" — adding pieces to kilograms would be meaningless. */
export function totalsByUom(items: { qty: number; uom: string }[]): string {
  const map = new Map<string, number>();
  for (const it of items) map.set(it.uom, (map.get(it.uom) ?? 0) + it.qty);
  return [...map].map(([uom, qty]) => `${fmtQty(qty)} ${uom}`.trim()).join(" + ") || "0";
}

/** Material + description + size on one cell, skipping blanks. */
export function itemDescription(it: {
  material?: string | null;
  description?: string | null;
  size?: string | null;
  shape?: string | null;
}): ReactNode {
  const main = [it.material, it.description].filter(Boolean).join(" — ");
  const spec = [it.shape, it.size].filter(Boolean).join(" ");
  return (
    <>
      {main || "—"}
      {spec && <div style={{ fontSize: "9px", fontWeight: 500 }}>{spec}</div>}
    </>
  );
}
