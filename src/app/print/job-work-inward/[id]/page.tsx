import { prisma } from "@/lib/prisma";
import { getPrintSetting } from "@/lib/print-settings";
import { notFound } from "next/navigation";
import PrintToolbar from "@/app/print/PrintToolbar";

export const dynamic = "force-dynamic";

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  const dt = new Date(d);
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${String(dt.getDate()).padStart(2, "0")}-${m[dt.getMonth()]}-${dt.getFullYear()}`;
}

const asset = (url: string) => (url.startsWith("/uploads") ? `/api${url}` : url);

/**
 * Job Work Inward receipt — the acknowledgement handed to the customer's driver
 * that their material has been received for job work. Visual language mirrors
 * the Delivery Order printout.
 */
export default async function PrintJobWorkInwardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await prisma.jobWorkInward.findUnique({
    where: { id },
    include: {
      customer: { include: { addresses: true } },
      receivedBy: { select: { name: true } },
      workOrder: { select: { workOrderNo: true, jobDescription: true } },
      items: { orderBy: { sortOrder: "asc" }, include: { uom: { select: { uomName: true } } } },
    },
  });
  if (!doc) notFound();

  const [company, settings] = await Promise.all([
    prisma.companyProfile.findFirst({ where: { status: "Active" } }),
    getPrintSetting("purchase"),
  ]);
  const companyName = company?.companyName || "Vision Fab Private Limited";
  const totalQty = doc.items.reduce((s, i) => s + Number(i.quantity), 0);

  return (
    <>
      <style>{`
        @page { size: A4; margin: 0; }
        body { margin: 0; padding: 0; background: #fff; color: #111; font-family: var(--print-font); }
        .page { width: 210mm; min-height: 297mm; padding: 12mm; box-sizing: border-box; }
        @media screen { body { background: #f1f1f1; } .page { box-shadow: 0 2px 12px rgba(0,0,0,0.08); margin: 12px auto; background: #fff; } }
        @media print { @page { size: A4; margin: 12mm; } .page { width: auto; min-height: 0; padding: 0; } .items-table tr { break-inside: avoid; } }
        .header { display: flex; justify-content: space-between; margin-bottom: 5mm; }
        .header-left { width: 40%; }
        .header-left img { max-width: 100%; height: auto; max-height: 60px; }
        .tagline { font-size: 11px; font-weight: 600; margin-top: 2px; }
        .header-right { width: 55%; }
        .company-name { color: #d00000; font-size: 20px; font-weight: bold; margin-bottom: 4px; }
        .company-details { font-size: 10px; line-height: 1.3; font-weight: 500; }
        .main-box { border: 1.5px solid #63a0d4; }
        .title-bar { text-align: center; padding: 4px 8px; border-bottom: 1.5px solid #63a0d4; color: #0070c0; font-size: 16px; font-weight: bold; }
        .info-grid { display: grid; grid-template-columns: 50% 50%; border-bottom: 1.5px solid #63a0d4; }
        .info-left { border-right: 1.5px solid #63a0d4; }
        .info-head { text-align: center; font-size: 10px; font-weight: bold; border-bottom: 1px solid #63a0d4; padding: 2px; }
        .info-table { width: 100%; border-collapse: collapse; font-size: 10px; }
        .info-table td { padding: 3px 6px; vertical-align: top; font-weight: 600; }
        .info-table td:first-child { font-weight: bold; width: 95px; }
        .items-table { width: 100%; border-collapse: collapse; text-align: center; font-size: 10px; }
        .items-table th { background: #e6f2ff; border-bottom: 1.5px solid #63a0d4; border-right: 1.5px solid #63a0d4; padding: 4px; }
        .items-table td { border-right: 1.5px solid #63a0d4; border-bottom: 1px solid #e1e1e1; padding: 4px; vertical-align: top; font-weight: 600; }
        .items-table th:last-child, .items-table td:last-child { border-right: none; }
        .items-table .l { text-align: left; } .items-table .r { text-align: right; }
        .items-table tr.total td { border-top: 1.5px solid #63a0d4; border-bottom: none; background: #e6f2ff; font-weight: bold; }
        .note { font-size: 10px; font-weight: bold; text-align: center; padding: 6px; border-top: 1.5px solid #63a0d4; text-transform: uppercase; }
        .footer-box { margin-top: 20px; font-size: 10px; padding: 10px; border: 1.5px solid #63a0d4; display: flex; justify-content: space-between; min-height: 80px; }
        .signature-box { width: 45%; text-align: center; display: flex; flex-direction: column; justify-content: flex-end; }
        .signature-line { border-top: 1px solid #000; width: 80%; margin: 0 auto; padding-top: 4px; font-weight: bold; }
      `}</style>

      <PrintToolbar doc="job-work-inward" id={id} label="Print Receipt" />

      <div className="page">
        <div className="header">
          <div className="header-left">
            <img src={company?.uploadUrl ? asset(company.uploadUrl) : "/logo.jpg"} alt="Logo" />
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
        <div style={{ borderBottom: "2px solid #000", marginBottom: "4px" }} />

        <div className="main-box">
          <div className="title-bar">
            JOB WORK MATERIAL RECEIPT{doc.status === "Void" ? " (VOID)" : ""}
          </div>

          <div className="info-grid">
            <div className="info-left">
              <div className="info-head">Received From</div>
              <table className="info-table">
                <tbody>
                  <tr><td>M/S</td><td>{doc.customer.customerName}</td></tr>
                  <tr><td>Address</td><td>{doc.customer.addresses?.[0]?.address || ""}</td></tr>
                  <tr><td>GSTIN</td><td>{doc.customer.gstin || ""}</td></tr>
                </tbody>
              </table>
            </div>
            <div>
              <table className="info-table">
                <tbody>
                  <tr><td>Receipt No.</td><td style={{ fontWeight: "bold" }}>{doc.jwiNo}</td></tr>
                  <tr><td>Date</td><td>{fmtDate(doc.date)}</td></tr>
                  <tr><td>Customer DC No.</td><td>{doc.customerDcNo || "—"}</td></tr>
                  <tr><td>Customer DC Date</td><td>{fmtDate(doc.customerDcDate) || "—"}</td></tr>
                  <tr><td>Work Order</td><td>{doc.workOrder?.workOrderNo || "—"}</td></tr>
                  <tr><td>Vehicle No.</td><td>{doc.vehicleNo || "—"}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <table className="items-table">
            <thead>
              <tr>
                <th style={{ width: "5%" }}>S/N</th>
                <th style={{ width: "17%" }}>Part No</th>
                <th style={{ width: "38%" }}>Description</th>
                <th style={{ width: "10%" }}>Quantity</th>
                <th style={{ width: "10%" }}>UOM</th>
                <th style={{ width: "20%" }}>Condition / Remark</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((it, idx) => (
                <tr key={it.id}>
                  <td>{idx + 1}</td>
                  <td>{it.partNo || "—"}</td>
                  <td className="l">{it.description}</td>
                  <td className="r">{Number(it.quantity)}</td>
                  <td>{it.uom?.uomName || "—"}</td>
                  <td className="l">{it.remark || ""}</td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={3} className="r">Total Quantity</td>
                <td className="r">{totalQty}</td>
                <td colSpan={2} />
              </tr>
            </tbody>
          </table>
          {doc.remark && <div className="note" style={{ textTransform: "none", fontWeight: 600 }}>Remark: {doc.remark}</div>}
          <div className="note">Customer-owned material received for job work only — not purchased, not for sale</div>
        </div>

        <div className="footer-box">
          <div className="signature-box">
            <div className="signature-line">Delivered By (Customer)</div>
          </div>
          <div className="signature-box">
            {settings?.enableSignature && settings?.signatureUrl && (
              <img
                src={asset(settings.signatureUrl)}
                alt="Signature"
                style={{ maxHeight: `${settings.signatureHeight ?? 40}px`, margin: "0 auto 4px auto" }}
              />
            )}
            <div className="signature-line">Received By {doc.receivedBy?.name ? `(${doc.receivedBy.name})` : ""} — For {companyName}</div>
          </div>
        </div>
      </div>
    </>
  );
}
