import { prisma } from "@/lib/prisma";
import PoBillShipToPrint, { hasPoShipTo } from "../../purchase-order/PoBillShipToPrint";
import { notFound } from "next/navigation";
import PrintToolbar from "@/app/print/PrintToolbar";
import CompanyLogo from "../../purchase-order/[id]/CompanyLogo";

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

export default async function PrintPurchaseOrderSubconPage(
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
        include: { 
          poUom: true,
          masterMainProcess: true,
          masterRoutingProcess: true,
          woRoutingProcess: {
            include: { routingProcess: true }
          }
        },
        orderBy: { sortOrder: 'asc' }
      }
    }
  });

  if (!po) notFound();

  const showShipTo = hasPoShipTo(po);
  const primarySupplierAddress = po.supplier?.addresses?.find((a) => a.isDefault)?.address || po.supplier?.addresses?.[0]?.address || "";
  
  return (
    <>
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        body { margin: 0; padding: 0; background: #fff; color: #111; font-family: var(--print-font); }
        .page { width: 210mm; min-height: 297mm; padding: 15mm 20mm; box-sizing: border-box; position: relative; font-size: 12px; }
        .dyn { color: #3b82f6; }
        
        .header-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
        .logo-box { width: 55%; display: flex; align-items: center; justify-content: center; min-height: 80px; padding: 10px; }
        .company-info { width: 40%; font-size: 11px; line-height: 1.4; }
        
        h1.title { text-align: center; font-size: 18px; margin: 20px 0; font-weight: bold; text-decoration: underline; }
        
        table.items-table { width: 100%; border-collapse: collapse; border: 1px solid #111; font-size: 11px; margin-top: 15px; }
        table.items-table > * > tr > th, table.items-table > * > tr > td { border: 1px solid #111; padding: 5px; }
        table.items-table th { color: #111; font-weight: bold; }
        
        @media screen {
          body { background: #f1f1f1; }
          .page { box-shadow: 0 4px 20px rgba(0,0,0,0.1); margin: 20px auto; background: #fff; }
          .print-actions { position: fixed; top: 12px; right: 12px; z-index: 100; }
          .print-actions button { padding: 10px 16px; font-size: 14px; font-weight: 600; background: #1e3a8a; color: #fff; border: 0; border-radius: 6px; cursor: pointer; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
          .print-actions button:hover { background: #1e40af; }
        }
        @media print { .print-actions { display: none; } }
      `}</style>

      <PrintToolbar doc="purchase-order-subcon" id={id} label="Print PO" />

      <div className="page">
        <div className="header-row">
          <div className="logo-box">
            <CompanyLogo src={po.company?.uploadUrl || ""} alt="COMPANY LOGO" style={{ maxHeight: "60px", maxWidth: "100%", objectFit: "contain" }} />
          </div>
          <div className="company-info dyn">
            <div style={{ fontSize: '13px', marginBottom: '4px' }}>{po.company?.companyName}</div>
            <div style={{ whiteSpace: 'pre-wrap', marginBottom: '4px' }}>{po.company?.address}</div>
            <div>T (65) {po.company?.phoneNo}</div>
            <div>F (65) {po.company?.faxNo}</div>
            <div style={{ marginTop: '4px' }}>GST Reg No. : {po.company?.gstRegistrationNo}</div>
          </div>
        </div>

        <h1 className="title">PURCHASE ORDER - SUBCON</h1>

        <div style={{ display: 'flex', alignItems: 'stretch', gap: '16px', marginBottom: '15px' }}>
          <div style={{ width: showShipTo ? '50%' : '100%', border: '1px solid #111', padding: '6px 8px', boxSizing: 'border-box' }}>
            <div style={{ marginBottom: '2px' }}>To :</div>
            <div className="dyn font-bold" style={{ fontSize: '13px', marginBottom: '2px' }}>{po.supplier?.supplierName}</div>
            <div className="dyn" style={{ whiteSpace: 'pre-wrap', marginBottom: '4px' }}>{primarySupplierAddress}</div>
            <div style={{ marginBottom: '2px' }}>Attn : <span className="dyn">{po.contactPerson?.contactPersonName || "—"}</span></div>
            <div style={{ display: 'flex', gap: '20px', marginBottom: '2px' }}>
              <div>Tel : <span className="dyn">{po.telNo || "—"}</span></div>
              <div>Fax : <span className="dyn">{po.faxNo || "—"}</span></div>
            </div>
            <div>Email : <span className="dyn">{po.email || "—"}</span></div>

            <table style={{ width: '100%', maxWidth: '320px', borderCollapse: 'collapse', fontSize: '11px', marginTop: '12px' }}>
              <tbody>
                <tr><td style={{ width: '35%', paddingBottom: '4px' }}>PO No</td><td style={{ width: '5%', paddingBottom: '4px' }}>:</td><td className="dyn" style={{ paddingBottom: '4px' }}>{po.poNo}</td></tr>
                <tr><td style={{ paddingBottom: '4px' }}>Date</td><td style={{ paddingBottom: '4px' }}>:</td><td className="dyn" style={{ paddingBottom: '4px' }}>{fmtDate(po.date)}</td></tr>
                <tr><td style={{ paddingBottom: '4px' }}>Purchaser</td><td style={{ paddingBottom: '4px' }}>:</td><td className="dyn" style={{ paddingBottom: '4px' }}>{po.purchaser?.name}</td></tr>
                <tr><td style={{ paddingBottom: '4px' }}>Email</td><td style={{ paddingBottom: '4px' }}>:</td><td className="dyn" style={{ paddingBottom: '4px' }}>{po.purchaser?.email}</td></tr>
              </tbody>
            </table>
          </div>

          {showShipTo && (
            <div style={{ width: '50%', display: 'flex' }}>
              <PoBillShipToPrint po={po} style={{ marginTop: 0, height: '100%' }} />
            </div>
          )}
        </div>

        <table className="items-table">
          <thead>
            <tr>
              <th style={{ width: '5%' }}>Item</th>
              <th style={{ width: '32%' }}>Material</th>
              <th style={{ width: '12%', textAlign: 'center' }}>Main<br/>Process</th>
              <th style={{ width: '12%', textAlign: 'center' }}>Routing<br/>Process</th>
              <th style={{ width: '11%' }}>Delivery<br/>Date</th>
              <th style={{ width: '6%', textAlign: 'center' }}>Qty</th>
              <th style={{ width: '6%', textAlign: 'center' }}>UOM</th>
              <th style={{ width: '8%', textAlign: 'center' }}>Unit<br/>Price</th>
              <th style={{ width: '8%', textAlign: 'center' }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {po.items.map((it, idx) => (
              <tr key={it.id} className="dyn">
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px' }}>{idx + 1}</td>
                <td style={{ verticalAlign: 'top', paddingTop: '5px' }}>
                  <div style={{ marginBottom: '8px' }}>
                    <div>{it.material || it.description}</div>
                  </div>
                  {(it.thickness || it.hardness) && (
                    <div style={{ fontSize: '10px' }}>
                      {it.thickness && <div><span style={{ color: '#111' }}>Thickness : </span>{it.thickness}</div>}
                      {it.hardness && <div><span style={{ color: '#111' }}>Hardness : </span>{it.hardness}</div>}
                    </div>
                  )}
                </td>
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px', color: '#888' }}>
                  <span className="dyn">{it.masterMainProcess?.process || "—"}</span>
                </td>
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px', color: '#888' }}>
                  <span className="dyn">{it.masterRoutingProcess?.routingProcess || it.woRoutingProcess?.routingProcess?.routingProcess || "—"}</span>
                </td>
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px' }}>{fmtDate(it.deliveryDate)}</td>
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px' }}>{formatNumber(it.quantity, 0)}</td>
                <td style={{ textAlign: 'center', verticalAlign: 'top', paddingTop: '5px' }}>{it.poUom?.uomName}</td>
                <td style={{ textAlign: 'right', verticalAlign: 'top', paddingTop: '5px' }}>{formatNumber(it.unitPrice)}</td>
                <td style={{ textAlign: 'right', verticalAlign: 'top', paddingTop: '5px' }}>{formatNumber(it.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={5} rowSpan={3} style={{ border: 'none', padding: '15px 10px 0 0', verticalAlign: 'top' }}>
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
            <tr>
              <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <span>{po.taxType?.taxType || 'GST'} @ {po.taxRate?.toString()}% :</span>
                </div>
              </td>
              <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.taxAmount)}</td>
            </tr>
            <tr>
              <td colSpan={3} style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <span>Total {po.currency?.code} :</span>
                </div>
              </td>
              <td className="dyn" style={{ padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{formatNumber(po.amountAfterTax)}</td>
            </tr>
          </tfoot>
        </table>

        <div style={{ border: '1px solid #111', padding: '15px', marginTop: '20px', minHeight: '130px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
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
          
          <div style={{ marginTop: '30px' }}>
            <div style={{ textAlign: 'right', fontSize: '11px', marginBottom: '20px' }}>
              Approved By : <span className="dyn">{po.purchaser?.name}</span>
            </div>
            <div style={{ textAlign: 'center', fontSize: '10px' }}>
              This is computer-generated document. No signature is required.
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
