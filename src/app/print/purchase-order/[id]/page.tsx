import { prisma } from "@/lib/prisma";
import PoBillShipToPrint, { hasPoShipTo } from "../PoBillShipToPrint";
import { notFound } from "next/navigation";
import PrintToolbar from "@/app/print/PrintToolbar";
import CompanyLogo from "./CompanyLogo";
import { resolveSellerStateCode, resolveStateCode, roundTo2 } from "@/lib/gst";
import { getPrintSetting } from "@/lib/print-settings";
import { amountInWords } from "@/lib/amount-in-words";
import { materialImageSrc } from "@/app/print/MaterialImagesPrint";

export const dynamic = "force-dynamic";

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.toLocaleString('en-US', { month: 'short' }));
  return `${dd}-${mm}-${dt.getFullYear()}`;
}

const formatNumber = (num: any, decimals: number = 2) => {
  if (num === null || num === undefined) return "0.00";
  return Number(num).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export default async function PrintPurchaseOrderPage(
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      company: true,
      supplier: {
        include: { addresses: true }
      },
      currency: true,
      taxType: true,
      contactPerson: true,
      purchaser: true,
      items: {
        include: { poUom: true, internalUom: true, taxType: true, materialProfile: true }
      }
    }
  });

  if (!po) notFound();

  const settings = await getPrintSetting("purchase");

  // Tax is stored per line; fall back to the line's tax profile, then the PO-level rate.
  const lineTaxRate = (it: (typeof po.items)[number]) =>
    Number(it.taxRate) || Number(it.taxType?.taxRate) || Number(po.taxRate) || 0;

  // Material column: part no + material name from the profile (e.g. "MAT-001-ROUNDBAR"); free-text lines keep what was typed.
  const materialLabel = (it: (typeof po.items)[number]) => {
    const mp = it.materialProfile;
    if (!mp) return it.material;
    return [mp.partNo, mp.description].filter(Boolean).join("-") || it.material;
  };

  const showShipTo = hasPoShipTo(po);
  // Latest approver signs off: second tier if it ran, else first tier.
  const approvedByName = po.secondApproverName || po.firstApproverName || po.approverName || "";
  const primarySupplierAddress = po.supplier?.addresses?.find((a) => a.isDefault)?.address || po.supplier?.addresses?.[0]?.address || "";

  // Intra-state (CGST + SGST) when the supplier is in our state, else inter-state (IGST).
  // If the supplier's state can't be resolved, fall back to the tax type naming IGST.
  const companyState = resolveSellerStateCode(po.company);
  const supplierState = resolveStateCode(po.supplierGst, primarySupplierAddress);
  const isInterState = supplierState
    ? supplierState !== companyState
    : po.items.some((it) => /igst/i.test(it.taxType?.taxType || ""));

  // Tax summary: CGST / SGST (or IGST) rows per rate, from each line's stored tax amount.
  type TaxRow = { component: "CGST" | "SGST" | "IGST"; rate: number; amount: number };
  const taxRowMap = new Map<string, TaxRow>();
  const addTax = (component: TaxRow["component"], rate: number, amount: number) => {
    const key = `${component}|${rate}`;
    const row = taxRowMap.get(key) || { component, rate, amount: 0 };
    row.amount = roundTo2(row.amount + amount);
    taxRowMap.set(key, row);
  };
  for (const it of po.items) {
    const rate = lineTaxRate(it);
    const tax = Number(it.taxAmount) || roundTo2(((Number(it.amount) || 0) * rate) / 100);
    if (!rate && !tax) continue;
    if (isInterState) {
      addTax("IGST", rate, tax);
    } else {
      const cgst = roundTo2(tax / 2);
      addTax("CGST", rate / 2, cgst);
      addTax("SGST", rate / 2, roundTo2(tax - cgst));
    }
  }
  const componentOrder = { CGST: 0, SGST: 1, IGST: 2 };
  const taxRows = Array.from(taxRowMap.values()).sort(
    (a, b) => componentOrder[a.component] - componentOrder[b.component] || a.rate - b.rate,
  );
  
  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        body { margin: 0; padding: 0; background: #fff; color: #111; font-family: var(--print-font); }
        .page { width: 210mm; min-height: 297mm; padding: 10mm; box-sizing: border-box; position: relative; font-size: 12px; }
        .dyn { color: #3b82f6; }
        
        .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
        .logo-box { width: 55%; display: flex; align-items: center; justify-content: center; min-height: 80px; padding: 10px; }
        .company-info { width: 40%; font-size: 11px; line-height: 1.4; }
        
        h1.title { text-align: center; font-size: 18px; margin: 20px 0; font-weight: bold; text-decoration: underline; }
        
        /* Fixed layout: column widths come from the header percentages, never from cell content,
           so long material codes or big amounts wrap inside their cell instead of pushing the
           table past the A4 frame. */
        table.items-table { width: 100%; table-layout: fixed; border-collapse: collapse; border: 1px solid #111; font-size: 10px; margin-top: 15px; }
        table.items-table > * > tr > th, table.items-table > * > tr > td { border: 1px solid #111; padding: 4px 2px; overflow-wrap: anywhere; }
        table.items-table th { color: #111; font-weight: bold; font-size: 9px; overflow-wrap: normal; }
        table.items-table > thead > tr > th { padding: 4px 1px; }

        .frame { border: 1px solid #111; min-height: calc(297mm - 20mm); padding: 10px 12px; box-sizing: border-box; }
        .party-box { border: 1px solid #111; display: flex; font-size: 11px; box-sizing: border-box; min-width: 0; overflow-wrap: anywhere; }
        .party-box > * { min-width: 0; }
        .party-box.stacked { flex-direction: column; }
        .party-box > .vendor { padding: 6px 8px; flex: 1 1 60%; }
        .party-box > .po-info { padding: 6px 8px; flex: 1 1 40%; border-left: 1px solid #111; }
        .party-box.stacked > .po-info { border-left: 0; border-top: 1px solid #111; }
        table.vendor-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        table.vendor-table td, table.vendor-table th { padding: 2px 4px; vertical-align: top; text-align: left; }
        table.vendor-table th.vendor-head { font-weight: bold; padding-bottom: 4px; }
        table.vendor-table td.vendor-label { width: 60px; font-weight: bold; white-space: nowrap; }
        table.po-info-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        table.po-info-table td { padding: 2px 4px; vertical-align: top; }

        /* Layout table: the browser repeats its thead at the top of every printed page,
           so the company header + PO details appear on each page. */
        .print-layout { width: 100%; table-layout: fixed; border-collapse: collapse; }
        .print-layout > thead { display: table-header-group; }
        .print-layout > thead > tr > td,
        .print-layout > tbody > tr > td { padding: 0; vertical-align: top; }

        @media screen {
          body { background: #f1f1f1; }
          .page { box-shadow: 0 4px 20px rgba(0,0,0,0.1); margin: 20px auto; background: #fff; }
          .print-actions { position: fixed; top: 12px; right: 12px; z-index: 100; }
          .print-actions button { padding: 10px 16px; font-size: 14px; font-weight: 600; background: #1e3a8a; color: #fff; border: 0; border-radius: 6px; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
          .print-actions button:hover { background: #1e40af; }
        }
        @media print {
          .print-actions { display: none; }
          /* Margins come from @page so every printed page gets them, not just the first. */
          @page { margin: 10mm; }
          .page { width: auto; min-height: 0; padding: 0; }
          /* Close the frame border at each page break instead of leaving it open. */
          .frame { min-height: 276mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
          /* Let the items table split across pages; repeat the column headers, keep rows whole. */
          table.items-table > thead { display: table-header-group; }
          table.items-table > tbody > tr { break-inside: avoid; }
          table.items-table > tbody.summary-rows { break-inside: avoid; }
          .sign-box { break-inside: avoid; }
        }
      `}</style>

      <PrintToolbar doc="purchase-order" id={id} label="Print PO" />

      <div className="page">
        <div className="frame">
        <table className="print-layout">
        <thead>
        <tr>
        <td>
        <div className="header-row">
          <div className="logo-box">
            <CompanyLogo src={po.company?.uploadUrl || ""} alt="COMPANY LOGO" companyName={po.company?.companyName} style={{ maxHeight: "60px", maxWidth: "100%", objectFit: "contain" }} />
          </div>
          <div className="company-info dyn">
            <div style={{ fontSize: '13px', marginBottom: '4px' }}>{po.company?.companyName}</div>
            <div style={{ whiteSpace: 'pre-wrap', marginBottom: '4px' }}>{po.company?.address}</div>
            <div>T (65) {po.company?.phoneNo}</div>
            <div>F (65) {po.company?.faxNo}</div>
            <div style={{ marginTop: '4px' }}>GST Reg No. : {po.company?.gstRegistrationNo}</div>
          </div>
        </div>

        <h1 className="title">PURCHASE ORDER</h1>

        <div style={{ display: 'flex', alignItems: 'stretch', gap: '16px', marginBottom: '15px' }}>
          <div className={`party-box${showShipTo ? ' stacked' : ''}`} style={{ width: showShipTo ? '50%' : '100%' }}>
            <div className="vendor">
              <table className="vendor-table">
                <tbody>
                  <tr><th colSpan={2} className="vendor-head">Vendor Detail</th></tr>
                  <tr>
                    <td className="vendor-label">M/S</td>
                    <td className="dyn" style={{ fontWeight: 'bold' }}>{po.supplier?.supplierName}</td>
                  </tr>
                  <tr>
                    <td className="vendor-label">Address</td>
                    <td className="dyn" style={{ whiteSpace: 'pre-wrap' }}>{primarySupplierAddress || "—"}</td>
                  </tr>
                  <tr><td className="vendor-label">GSTIN</td><td className="dyn">{po.supplierGst || "—"}</td></tr>
                  <tr><td className="vendor-label">Attn</td><td className="dyn">{po.contactPerson?.contactPersonName || "—"}</td></tr>
                  <tr><td className="vendor-label">Phone</td><td className="dyn">{po.telNo || po.mobileNo || "—"}</td></tr>
                  <tr><td className="vendor-label">Email</td><td className="dyn">{po.email || "—"}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="po-info">
              <table className="po-info-table">
                <tbody>
                  <tr><td style={{ width: '90px' }}>PO No</td><td style={{ width: '10px' }}>:</td><td className="dyn">{po.poNo}</td></tr>
                  <tr><td>Date</td><td>:</td><td className="dyn">{fmtDate(po.date)}</td></tr>
                  <tr><td>Purchaser</td><td>:</td><td className="dyn">{po.purchaser?.name}</td></tr>
                  <tr><td>Email</td><td>:</td><td className="dyn">{po.purchaser?.email}</td></tr>
                  <tr><td>Payment Term</td><td>:</td><td className="dyn">{po.paymentTerm || "—"}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {showShipTo && (
            <div style={{ width: '50%', display: 'flex' }}>
              <PoBillShipToPrint po={po} style={{ marginTop: 0, height: '100%' }} />
            </div>
          )}
        </div>
        </td>
        </tr>
        </thead>
        <tbody>
        <tr>
        <td>

        <table className="items-table">
          <thead>
            <tr>
              {/* Widths sum to 100% (fixed table layout). */}
              <th style={{ width: '4%' }}>Item</th>
              <th style={{ width: '19%' }}>Material</th>
              <th style={{ width: '5%', textAlign: 'center' }}>Image</th>
              <th style={{ width: '5%' }}>HSN Code</th>
              <th style={{ width: '6%', textAlign: 'center' }}>Int Qty</th>
              <th style={{ width: '5%', textAlign: 'center' }}>Int UOM</th>
              <th style={{ width: '7%' }}>Shape</th>
              <th style={{ width: '6%' }}>Size</th>
              <th style={{ width: '7%' }}>Delivery Date</th>
              <th style={{ width: '8%', textAlign: 'center' }}>Qty</th>
              <th style={{ width: '4%', textAlign: 'center' }}>UOM</th>
              <th style={{ width: '7%', textAlign: 'center' }}>Unit<br/>Price</th>
              <th style={{ width: '8%', textAlign: 'center' }}>Tax</th>
              <th style={{ width: '9%', textAlign: 'center' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {po.items.map((it, idx) => (
              <tr key={it.id} className="dyn">
                <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                <td>
                  <div>{materialLabel(it)}</div>
                  {it.supplierMaterialNo && <div style={{ fontSize: '9px', color: '#555' }}>Supplier PN: {it.supplierMaterialNo}</div>}
                  {/* No Description column: free-text lines have no profile name, so their typed
                      description is the only thing naming the item — keep it under Material. */}
                  {!it.materialProfile && it.description && <div>{it.description}</div>}
                  {it.hsnDescription && <div style={{ fontSize: '9px', color: '#555' }}>{it.hsnDescription}</div>}
                  {it.remark && <div style={{ fontSize: '9px', color: '#555', whiteSpace: 'pre-wrap' }}>Remark: {it.remark}</div>}
                </td>
                <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '2px' }}>
                  {it.materialProfile?.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={materialImageSrc(it.materialProfile.imageUrl)}
                      alt={materialLabel(it)}
                      style={{ display: 'block', margin: '0 auto', maxWidth: '100%', maxHeight: '55px', objectFit: 'contain' }}
                    />
                  )}
                </td>
                <td>{it.hsnCode}</td>
                <td style={{ textAlign: 'right' }}>
                  {formatNumber(it.internalQuantity)}
                </td>
                <td style={{ textAlign: 'center' }}>{it.internalUom?.uomName}</td>
                <td>{it.shape}</td>
                <td>{it.size}</td>
                <td style={{ textAlign: 'center' }}>{fmtDate(it.deliveryDate)}</td>
                <td style={{ textAlign: 'right' }}>{formatNumber(it.quantity)}</td>
                <td style={{ textAlign: 'center' }}>{it.poUom?.uomName}</td>
                <td style={{ textAlign: 'right' }}>{formatNumber(it.unitPrice, 4)}</td>
                <td style={{ textAlign: 'center' }}>
                  {it.taxType?.taxType && <div>{it.taxType.taxType}</div>}
                  <div>{formatNumber(lineTaxRate(it))}%</div>
                  {Number(it.taxAmount) > 0 && <div style={{ fontSize: '9px', color: '#555' }}>{formatNumber(it.taxAmount)}</div>}
                </td>
                <td style={{ textAlign: 'right' }}>{formatNumber(it.amount)}</td>
              </tr>
            ))}
          </tbody>
          {/* Summary is a plain tbody, not a tfoot: a tfoot repeats on every printed page
              (totals would print before the last lines) and Chrome paginates it erratically. */}
          <tbody className="summary-rows">
            <tr>
              <td colSpan={10} rowSpan={3 + taxRows.length + (Number(po.roundOff) !== 0 ? 1 : 0)} style={{ border: 'none', padding: '15px 10px 0 0', verticalAlign: 'top' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', color: '#111' }}>
                  <tbody>
                    <tr>
                      <td style={{ verticalAlign: 'top', width: '70px', paddingBottom: '10px' }}>Require :</td>
                      <td style={{ paddingBottom: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ width: '12px', height: '12px', border: '1px solid #111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#111' }}>
                            {po.millCertificate && <span style={{ fontSize: '10px', lineHeight: 1 }}>✓</span>}
                          </div>
                          <span className="dyn">Mill Certificate</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                          <div style={{ width: '12px', height: '12px', border: '1px solid #111', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#111' }}>
                            {po.certOfConformance && <span style={{ fontSize: '10px', lineHeight: 1 }}>✓</span>}
                          </div>
                          <span className="dyn">Certificate of Conformance</span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ verticalAlign: 'top', paddingTop: '10px' }}>Remark :</td>
                      <td className="dyn" style={{ minHeight: '40px', paddingBottom: '4px', paddingTop: '10px' }}>
                        <div style={{ borderBottom: '1px dotted #3b82f6', display: 'inline-block', minWidth: '100%', whiteSpace: 'pre-wrap' }}>{po.remark}</div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </td>
              <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <span>Total :</span>
                </div>
              </td>
              <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.amountBeforeTax)}</td>
            </tr>
            {taxRows.map((r) => (
              <tr key={`${r.component}|${r.rate}`}>
                <td colSpan={3} style={{ padding: '4px 6px', textAlign: 'right' }}>
                  {r.component} @ {formatNumber(r.rate)}% :
                </td>
                <td className="dyn" style={{ padding: '4px 6px', textAlign: 'right' }}>{formatNumber(r.amount)}</td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <span>Total Tax :</span>
                </div>
              </td>
              <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.taxAmount)}</td>
            </tr>
            {Number(po.roundOff) !== 0 && (
              <tr>
                <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                    <span>Round Off :</span>
                  </div>
                </td>
                <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.roundOff)}</td>
              </tr>
            )}
            <tr>
              <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <span>Total {po.currency?.code} :</span>
                </div>
              </td>
              <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.amountAfterTax)}</td>
            </tr>
            <tr>
              <td colSpan={14} style={{ padding: '6px', fontSize: '11px' }}>
                Amount in words : <span className="dyn" style={{ fontWeight: 'bold' }}>{amountInWords(po.amountAfterTax, po.currency?.code)}</span>
              </td>
            </tr>
          </tbody>
        </table>

        <div className="sign-box" style={{ border: '1px solid #111', padding: '15px', marginTop: '20px', minHeight: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            {po.company?.as9100RequirementNote && (
              <div style={{ fontSize: '9px', lineHeight: '1.4' }}>
                <div style={{ fontWeight: 'bold', textDecoration: 'underline', marginBottom: '4px' }}>Requirement (AS9100 product) - Supplier shall:</div>
                <div>- Notify {po.company?.companyName || "Vision One Pte Ltd"} on non-conforming products</div>
                <div>- Obtain {po.company?.companyName || "Vision One Pte Ltd"}'s approval for non-conforming product disposition</div>
                <div>- Notify {po.company?.companyName || "Vision One Pte Ltd"} and obtain approval for :</div>
                <div style={{ marginLeft: '10px' }}>- changes in product and/or process</div>
                <div style={{ marginLeft: '10px' }}>- change of outsource service provider</div>
                <div style={{ marginLeft: '10px' }}>- change of manufacturing facility location</div>
                <div>- Applicable records to be retained for at least 3 years</div>
                <div>- Provide right of access to {po.company?.companyName || "Vision One Pte Ltd"}, its customer and regulatory authorities to applicable facilities, at any level of the supply chain, involved in the order and all applicable records.</div>
              </div>
            )}
          </div>
          
          <div style={{ marginTop: '30px', display: 'flex', justifyContent: 'flex-end' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '200px' }}>
              <div style={{ fontSize: '11px', marginBottom: '10px', width: '100%', textAlign: 'center' }}>
                Approved By : <span className="dyn" style={{ fontWeight: 'bold' }}>{approvedByName}</span>
              </div>
              {settings?.enableSignature && settings?.signatureUrl ? (
                <img
                  src={settings.signatureUrl.startsWith("/uploads") ? `/api${settings.signatureUrl}` : settings.signatureUrl}
                  alt="Signature"
                  style={{ maxHeight: `${settings.signatureHeight ?? 40}px`, marginBottom: "4px" }}
                />
              ) : (
                <div style={{ height: `${settings?.signatureHeight ?? 40}px` }}></div>
              )}
              <div style={{ borderTop: '1px solid #111', width: '100%' }}></div>
            </div>
          </div>
        </div>
        </td>
        </tr>
        </tbody>
        </table>
        </div>
      </div>
    </>
  );
}
