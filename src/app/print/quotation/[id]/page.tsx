import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import PrintToolbar from "@/app/print/PrintToolbar";
import CompanyLogo from "@/app/print/purchase-order/[id]/CompanyLogo";
import { GST_STATE_CODES, resolveStateCode } from "@/lib/gst";
import { amountInWords } from "@/lib/amount-in-words";

export const dynamic = "force-dynamic";

function fmt(n: any) {
  return Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  const dt = new Date(d);
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${dt.getFullYear()}`;
}

/**
 * Quote arbitrary text as a CSS string for `content:`. `<` is escaped too so a
 * value can never close the surrounding <style> element.
 */
function cssString(s: string) {
  return `"${s.replace(/[\\"<\r\n]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;
}

export default async function PrintQuotationPage(
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const q = await prisma.quotation.findUnique({
    where: { id },
    include: {
      items: { orderBy: { sortOrder: "asc" }, include: { part: true, uom: true } },
      salesperson: true,
      preparedBy: true,
      customer: { include: { addresses: true, contactPersons: { where: { status: "Active" } } } },
      contactPerson: true,
      currency: true,
      taxType: true,
      paymentTerm: true,
    },
  });
  if (!q) notFound();

  const company = await prisma.companyProfile.findFirst({ where: { status: "Active" } });
  const address =
    q.customer.addresses.find((a) => a.isDefault) || q.customer.addresses[0];

  const contact =
    q.contactPerson ||
    q.customer.contactPersons.find((c) => c.isDefault) ||
    q.customer.contactPersons[0];

  const currencyCode = q.currency?.code || "INR";
  const taxLabel = q.taxType
    ? `Add (${q.taxRate ?? q.taxType.taxRate}%)`
    : "Add Tax";

  const companyName = company?.companyName || "Vision Fab Private Limited";
  const footerLine = company
    ? `${company.address || ""}${company.rocNo ? `, (Co. reg. No.: ${company.rocNo})` : ""} Telephone: ${company.phoneNo || ""} / Fax: ${company.faxNo || ""}`
    : "";

  // State line, e.g. "Tamil Nadu ( 33 )"
  const stateCode = resolveStateCode(q.customer.gstin, address?.state || address?.address);
  const stateLine = stateCode
    ? `${GST_STATE_CODES[stateCode] || address?.state || ""} ( ${stateCode} )`
    : address?.state || "";

  const ourContact = q.salesperson?.name || "—";
  // Older quotations have no Prepared By; they printed Our Contact there.
  const preparedBy = q.preparedBy?.name || ourContact;
  const customerContact = contact?.contactPersonName || q.customer.customerName;
  const hasTerms = q.leadTime || q.incoterms || q.remark || q.termsAndConditions;

  const header = (
    <div className="hdr">
      <div className="hdr-no">
        Quotation No.: <b>{q.quotationNo}</b>
      </div>
      <CompanyLogo
        src={company?.uploadUrl || "/logo.jpg"}
        alt="Logo"
        companyName={companyName}
        style={{ maxHeight: "48px", maxWidth: "180px", mixBlendMode: "multiply" }}
      />
    </div>
  );

  // On screen the footer sits at the end of each sheet. On paper/PDF it moves
  // into the @page margin box so it repeats on every printed page with a real
  // "n/total" count — the item list can run onto any number of pages.
  const footer = (
    <div className="ftr">
      <span>{footerLine}</span>
    </div>
  );

  return (
    <>
      <style>{`
        @page {
          size: A4 portrait;
          margin: 14mm 15mm 14mm;
          @bottom-left {
            content: counter(page) "/" counter(pages) "\\00a0\\00a0\\00a0\\00a0\\00a0" ${cssString(footerLine)};
            font-family: Calibri, Carlito, "Segoe UI", Arial, sans-serif;
            font-size: 7.5pt;
            color: #444;
            vertical-align: middle;
          }
        }
        body { margin: 0; padding: 0; background: #fff; color: #222; }
        .print-actions { position: fixed; top: 12px; right: 12px; z-index: 100; }

        .page {
          width: 210mm;
          min-height: 297mm;
          padding: 14mm 15mm 10mm;
          box-sizing: border-box;
          margin: 0 auto;
          background: #fff;
          position: relative;
          display: flex;
          flex-direction: column;
          font-size: 10pt;
        }
        .page + .page { page-break-before: always; break-before: page; }
        .body { flex: 1; }

        @media screen {
          body { background: #f1f5f9; padding: 20px 0; }
          .page { box-shadow: 0 4px 20px rgba(0,0,0,0.08); margin-bottom: 20px; }
        }
        @media print {
          .print-actions { display: none !important; }
          /* @page supplies the margins and the footer; the sheet just flows. */
          .page { box-shadow: none; margin: 0; width: auto; min-height: 0; padding: 0; }
          .ftr { display: none; }
          .items thead { display: table-header-group; }
          .items tr, .totals { break-inside: avoid; }
        }

        .hdr { display: flex; justify-content: space-between; align-items: flex-start; }
        .hdr-no { font-size: 9.5pt; color: #333; padding-top: 6px; }

        .ftr { display: flex; gap: 22px; font-size: 7.5pt; color: #444; }

        /* Cover page */
        .cover-title {
          margin-top: 75mm;
          text-align: center;
          font-size: 15pt;
          letter-spacing: 0.2px;
          color: #111;
        }
        .cover-info {
          width: 100%;
          margin-top: 18mm;
          border-collapse: collapse;
          font-size: 9.5pt;
        }
        .cover-info td {
          padding: 8px 10px;
          border-bottom: 1px solid #dcdcdc;
          vertical-align: top;
        }
        .cover-info td.k { color: #666; width: 16%; }
        .cover-info td.v { color: #111; width: 34%; }

        /* Detail page */
        .lbl { color: #c8900a; font-size: 10.5pt; margin-bottom: 6px; }
        .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 14mm; }
        .block { font-size: 9.5pt; line-height: 1.6; color: #111; }
        .customer { margin-top: 14mm; }
        .meta { margin-top: 14mm; display: flex; gap: 34mm; font-size: 9.5pt; }
        .meta b { color: #c8900a; font-weight: 700; }

        .sec-title { margin-top: 12mm; font-size: 13pt; color: #111; }

        .items { width: 100%; border-collapse: collapse; margin-top: 8mm; font-size: 9.5pt; }
        .items th {
          text-align: left;
          font-weight: 700;
          padding: 8px 8px;
          border-bottom: 2px solid #d4d4d4;
        }
        .items td { padding: 10px 8px; vertical-align: top; border-bottom: 1px solid #e5e5e5; }
        .items .r { text-align: right; font-variant-numeric: tabular-nums; }
        .items .c { text-align: center; }
        .items .remark-lbl { margin-top: 2px; }
        .items .remark { padding-left: 20px; white-space: pre-wrap; }

        .totals { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 9.5pt; }
        .totals td { padding: 8px 8px; }
        .totals td.k { font-weight: 700; }
        .totals td.v { text-align: right; font-variant-numeric: tabular-nums; }
        .totals tr.grand td { border-top: 2px solid #d4d4d4; font-weight: 700; font-size: 10.5pt; padding-top: 10px; }

        .terms { margin-top: 10mm; font-size: 9pt; line-height: 1.5; }
        .terms div + div { margin-top: 4px; }
        .terms .pre { white-space: pre-wrap; }
      `}</style>

      <PrintToolbar doc="quotation" id={id} label="Print Quotation" />

      {/* ── Page 1: cover ─────────────────────────────────────────── */}
      <div className="page">
        <div className="body">
          {header}

          <div className="cover-title">{q.title}</div>

          <table className="cover-info">
            <tbody>
              <tr>
                <td className="k">From</td>
                <td className="v">{companyName}</td>
                <td className="k">Our Contact</td>
                <td className="v">{ourContact}</td>
              </tr>
              <tr>
                <td className="k">Customer Name</td>
                <td className="v">{q.customer.customerName}</td>
                <td className="k">{(q.customerPoRef || q.refNo) ? "Reference No." : ""}</td>
                <td className="v">{q.customerPoRef || q.refNo || ""}</td>
              </tr>
              <tr>
                <td className="k">Quotation No.</td>
                <td className="v">{q.quotationNo}</td>
                <td className="k">Quote Validity</td>
                <td className="v">{q.quoteValidityDays} days</td>
              </tr>
              <tr>
                <td className="k">Revision Number</td>
                <td className="v">{q.revision}</td>
                <td className="k">Customer Contact</td>
                <td className="v">{customerContact}</td>
              </tr>
              <tr>
                <td className="k">Date</td>
                <td className="v">{fmtDate(q.date)}</td>
                <td className="k">Payment Terms</td>
                <td className="v">{q.paymentTerm?.name || "—"}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {footer}
      </div>

      {/* ── Page 2: details & items ──────────────────────────────── */}
      <div className="page">
        <div className="body">
          {header}

          <div className="two-col">
            <div>
              <div className="lbl">Our Contact</div>
              <div className="block">
                <div>{ourContact}</div>
                {q.salesperson?.email && <div>{q.salesperson.email}</div>}
              </div>
            </div>
            <div>
              <div className="lbl">Customer Contact</div>
              <div className="block">
                <div>{customerContact}</div>
                {contact?.email && <div>{contact.email}</div>}
                {(contact?.telNo || contact?.mobileNo) && <div>{contact.telNo || contact.mobileNo}</div>}
              </div>
            </div>
          </div>

          <div className="customer">
            <div className="lbl">Customer</div>
            <div className="block">
              <div>{q.customer.customerName}</div>
              {address?.address && <div style={{ whiteSpace: "pre-line", maxWidth: "95mm" }}>{address.address} {stateLine}</div>}
              {q.customer.gstin && <div>GSTIN: {q.customer.gstin}</div>}
            </div>
          </div>

          <div className="meta">
            <div><b>Date:</b> {fmtDate(q.date)}</div>
            <div><b>Prepared By:</b> {preparedBy}</div>
          </div>

          <div className="sec-title">Quote Items</div>

          <table className="items">
            <thead>
              <tr>
                <th>Finished Good</th>
                <th style={{ width: "70px" }}>UOM</th>
                <th className="r" style={{ width: "110px" }}>Unit Price ({currencyCode})</th>
                <th className="c" style={{ width: "50px" }}>Qty</th>
                <th className="r" style={{ width: "95px" }}>Price ({currencyCode})</th>
              </tr>
            </thead>
            <tbody>
              {q.items.map((it) => {
                const partNo = it.part?.partNo?.trim();
                return (
                  <tr key={it.id}>
                    <td>
                      <div>
                        {partNo ? `${partNo} — ` : ""}
                        {it.part?.description || "—"}
                      </div>
                      {it.part?.remark && (
                        <>
                          <div className="remark-lbl">REMARKS :</div>
                          <div className="remark">{it.part.remark}</div>
                        </>
                      )}
                    </td>
                    <td>{it.uom?.uomName || "—"}</td>
                    <td className="r">{fmt(it.unitPrice)}</td>
                    <td className="c">{it.quantity}</td>
                    <td className="r">{fmt(it.amount)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <table className="totals">
            <tbody>
              <tr>
                <td className="k">Sub Total</td>
                <td className="v">{fmt(q.subTotal)}</td>
              </tr>
              {Number(q.lumpSumDisc) > 0 && (
                <tr>
                  <td className="k">Less Discount</td>
                  <td className="v">- {fmt(q.lumpSumDisc)}</td>
                </tr>
              )}
              {q.taxType && (
                <tr>
                  <td className="k">{taxLabel}</td>
                  <td className="v">{fmt(q.taxAmount)}</td>
                </tr>
              )}
              <tr className="grand">
                <td className="k">Total Amount</td>
                <td className="v">{fmt(q.totalAmount)}</td>
              </tr>
              <tr>
                <td colSpan={2}>
                  <b>Amount in words:</b> <span className="dyn">{amountInWords(q.totalAmount, q.currency?.code)}</span>
                </td>
              </tr>
            </tbody>
          </table>

          {hasTerms && (
            <div className="terms">
              {q.leadTime && <div><b>Lead Time:</b> {q.leadTime}</div>}
              {q.incoterms && <div><b>Incoterms:</b> {q.incoterms}</div>}
              {q.remark && <div><b>Remarks:</b> {q.remark}</div>}
              {q.termsAndConditions && (
                <div>
                  <b>Terms &amp; Conditions:</b>
                  <div className="pre">{q.termsAndConditions}</div>
                </div>
              )}
            </div>
          )}
        </div>
        {footer}
      </div>
    </>
  );
}
