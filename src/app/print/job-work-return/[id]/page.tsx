import { prisma } from "@/lib/prisma";
import { getPrintSetting } from "@/lib/print-settings";
import { notFound } from "next/navigation";
import PrintToolbar from "@/app/print/PrintToolbar";
import { getReturn, type Return } from "@/lib/job-work";

export const dynamic = "force-dynamic";

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  const dt = new Date(d);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${dd}-${m[dt.getMonth()]}-${dt.getFullYear()}`;
}

const fmtQty = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 3 });

export default async function PrintJobWorkReturnPage(
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let doc: Return;
  try {
    doc = await getReturn(id);
  } catch {
    notFound();
  }

  const [customer, company, settings] = await Promise.all([
    prisma.customerProfile.findUnique({ where: { id: doc.customerId }, include: { addresses: true } }),
    prisma.companyProfile.findFirst({ where: { status: "Active" } }),
    getPrintSetting("purchase"),
  ]);

  const companyAddress = company?.address || "";
  const companyPhone = company?.phoneNo || "";
  const companyEmail = company?.email || "";
  const companyName = company?.companyName || "Vision Fab Private Limited";

  const customerName = customer?.customerName || doc.customerName;
  const customerAddress = customer?.addresses?.[0]?.address || "";
  const customerGstin = customer?.gstin || "";

  // Totals per UOM — adding pieces to kilograms would be meaningless.
  const totalsByUom = new Map<string, number>();
  for (const it of doc.items) totalsByUom.set(it.uomName, (totalsByUom.get(it.uomName) ?? 0) + it.quantity);
  const totals = [...totalsByUom].map(([uom, qty]) => `${fmtQty(qty)} ${uom}`.trim()).join(" + ");

  const footerImageUrl = settings?.enableInvoiceFooter && settings?.invoiceFooterUrl
    ? (settings.invoiceFooterUrl.startsWith("/uploads") ? `/api${settings.invoiceFooterUrl}` : settings.invoiceFooterUrl)
    : null;

  const footer = (
    <>
      <div className="footer-box">
        <div className="signature-box">
          <div className="signature-line">Received by Customer</div>
        </div>
        <div className="signature-box">
          {settings?.enableSignature && settings?.signatureUrl && (
            <img
              src={settings.signatureUrl.startsWith("/uploads") ? `/api${settings.signatureUrl}` : settings.signatureUrl}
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

  return (
    <>
      <style>{`
        @page { size: A4; margin: 0; }
        body { margin: 0; padding: 0; background: #fff; color: #111; font-family: var(--print-font); }
        .page { width: 210mm; min-height: 297mm; padding: 12mm 12mm; box-sizing: border-box; position: relative; }
        .print-actions { position: fixed; top: 12px; right: 12px; z-index: 100; }
        @media screen {
          body { background: #f1f1f1; }
          .page { box-shadow: 0 2px 12px rgba(0,0,0,0.08); margin: 12px auto; background: #fff; }
          .print-actions button { padding: 8px 14px; font-size: 13px; font-weight: 600; background: #c69200; color: #fff; border: 0; border-radius: 6px; cursor: pointer; }
        }
        @media print { .print-actions { display: none; } }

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

        .main-box { border: 1.5px solid #63a0d4; border-radius: 0; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
        .title-bar { text-align: center; padding: 4px 8px; border-bottom: 1.5px solid #63a0d4; }
        .title-bar .doc-title { color: #0070c0; font-size: 16px; font-weight: bold; }
        .title-bar .doc-subtitle { font-size: 9px; font-weight: 600; }
        .void-mark { color: #d00000; font-weight: bold; font-size: 12px; }

        .info-grid { display: grid; grid-template-columns: 50% 50%; border-bottom: 1.5px solid #63a0d4; }
        .info-left { border-right: 1.5px solid #63a0d4; padding: 0; }
        .info-right { padding: 0; }
        .info-left-header { text-align: center; font-size: 10px; font-weight: bold; border-bottom: 1px solid #63a0d4; padding: 2px; }
        .info-table { width: 100%; border-collapse: collapse; font-size: 10px; }
        .info-table td { padding: 3px 6px; vertical-align: top; font-weight: 600; }
        .info-table td:first-child { font-weight: bold; width: 80px; }

        .items-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10px; }
        .items-table th { background: #e6f2ff; border-bottom: 1.5px solid #63a0d4; border-right: 1.5px solid #63a0d4; padding: 4px; font-weight: bold; }
        .items-table th:last-child { border-right: none; }
        .items-table td { border-right: 1.5px solid #63a0d4; padding: 4px; vertical-align: top; font-weight: 600; }
        .items-table td:last-child { border-right: none; }
        .items-table .text-left { text-align: left; }
        .items-table .text-right { text-align: right; }
        .items-table tbody tr td { border-bottom: 1px solid #e1e1e1; }
        .items-table tbody tr:last-child td { border-bottom: none; }
        .items-table tbody tr.total-row td { border-top: 1.5px solid #63a0d4; border-bottom: none; font-weight: bold; background: #e6f2ff; }
        .items-table tbody tr.note-row td { border-top: 1.5px solid #63a0d4; border-bottom: none; padding: 8px 4px; text-align: center; font-weight: bold; text-transform: uppercase; font-size: 11px; }

        .remark { font-size: 10px; padding: 4px 8px; border-top: 1.5px solid #63a0d4; }
        .footer-box { margin-top: 20px; font-size: 10px; padding: 10px; border: 1.5px solid #63a0d4; display: flex; justify-content: space-between; min-height: 80px; }
        .signature-box { width: 45%; text-align: center; display: flex; flex-direction: column; justify-content: flex-end; }
        .signature-line { border-top: 1px solid #000; width: 80%; margin: 0 auto; padding-top: 4px; font-weight: bold; }

        /* Footer pinned to the bottom of the sheet. The tfoot holds an invisible copy of it
           that reserves the same height on every page, so content never runs underneath. */
        .footer-spacer { visibility: hidden; }
        .page-footer { position: absolute; left: 12mm; right: 12mm; bottom: 12mm; }
        @media print {
          .page-footer { position: fixed; left: 0; right: 0; bottom: 0; }
        }
      `}</style>

      <PrintToolbar doc="job-work-return" id={id} label="Print Challan" />

      <div className="page">
        <table className="print-layout">
          <thead>
            <tr>
              <td>
                <div className="header">
                  <div className="header-left">
                    <img src={company?.uploadUrl ? (company.uploadUrl.startsWith("/uploads") ? `/api${company.uploadUrl}` : company.uploadUrl) : "/logo.jpg"} alt="Logo" />
                    <div className="tagline">Your Engineering & Innovative Solution</div>
                  </div>
                  <div className="header-right">
                    <div className="company-name">{companyName}</div>
                    <div className="company-details">
                      <div>{companyAddress}</div>
                      <div>T(91) {companyPhone}</div>
                      <div>E mail.: {companyEmail}</div>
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
                    <div className="doc-title">JOB WORK RETURN CHALLAN</div>
                    <div className="doc-subtitle">Returnable / Job Work Delivery Challan</div>
                    {doc.status === "Void" && <div className="void-mark">VOID</div>}
                  </div>

                  <div className="info-grid">
                    <div className="info-left">
                      <div className="info-left-header">Deliver To</div>
                      <table className="info-table">
                        <tbody>
                          <tr>
                            <td>M/S</td>
                            <td className="dyn">{customerName}</td>
                          </tr>
                          <tr>
                            <td>Address</td>
                            <td className="dyn" style={{ whiteSpace: "pre-line" }}>{customerAddress}</td>
                          </tr>
                          <tr>
                            <td>GSTIN</td>
                            <td className="dyn">{customerGstin}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="info-right">
                      <table className="info-table">
                        <tbody>
                          <tr>
                            <td>JWR No.</td>
                            <td className="dyn" style={{ fontWeight: "bold" }}>{doc.jwrNo}</td>
                          </tr>
                          <tr>
                            <td>Date</td>
                            <td className="dyn">{fmtDate(doc.date)}</td>
                          </tr>
                          <tr>
                            <td>D.O. No.</td>
                            <td className="dyn">{doc.deliveryOrderNo || "—"}</td>
                          </tr>
                          <tr>
                            <td>Vehicle No.</td>
                            <td className="dyn">{doc.vehicleNo || "—"}</td>
                          </tr>
                          <tr>
                            <td>Issued By</td>
                            <td className="dyn">{doc.issuedByName || "—"}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <table className="items-table">
                    <thead>
                      <tr>
                        <th style={{ width: "5%" }}>#</th>
                        <th style={{ width: "13%" }}>Our Inward Ref</th>
                        <th style={{ width: "13%" }}>Part No</th>
                        <th style={{ width: "29%" }}>Description</th>
                        <th style={{ width: "11%" }}>Type</th>
                        <th style={{ width: "9%" }}>Qty</th>
                        <th style={{ width: "7%" }}>UOM</th>
                        <th style={{ width: "13%" }}>Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doc.items.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ height: "40px" }}></td>
                        </tr>
                      ) : (
                        doc.items.map((it, idx) => (
                          <tr key={it.id}>
                            <td>{idx + 1}</td>
                            <td className="dyn">{it.jwiNo}</td>
                            <td className="dyn">{it.partNo || "—"}</td>
                            <td className="text-left dyn">{it.description}</td>
                            <td className="dyn">{it.returnType}</td>
                            <td className="text-right dyn">{fmtQty(it.quantity)}</td>
                            <td className="dyn">{it.uomName || "—"}</td>
                            <td className="text-left dyn">{it.remark || ""}</td>
                          </tr>
                        ))
                      )}
                      <tr className="total-row">
                        <td colSpan={5} className="text-right">Total Quantity</td>
                        <td colSpan={3} className="text-left">{totals || "0"}</td>
                      </tr>
                      <tr className="note-row">
                        <td colSpan={8}>Material belongs to the customer and was received for job work only. Not for sale.</td>
                      </tr>
                    </tbody>
                  </table>

                  {doc.remark && (
                    <div className="remark">
                      <strong>Remark:</strong> <span className="dyn">{doc.remark}</span>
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
