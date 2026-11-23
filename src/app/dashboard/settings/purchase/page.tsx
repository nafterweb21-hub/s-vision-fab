import { getPrintSetting } from "@/lib/print-settings";
import PrintSettingsForm from "../_components/PrintSettingsForm";

export const dynamic = "force-dynamic";

export default async function Page() {
  const setting = await getPrintSetting("purchase");
  return (
    <PrintSettingsForm
      scope="purchase"
      title="Purchase Settings"
      description="Printout options for Purchase Orders, PO Subcon and Job Work Inward / Return."
      sections={["signature", "footer"]}
      initial={{
        enableSignature: setting.enableSignature,
        signatureUrl: setting.signatureUrl ?? "",
        signatureHeight: setting.signatureHeight,
        enableInvoiceBackground: setting.enableInvoiceBackground,
        invoiceBackgroundUrl: setting.invoiceBackgroundUrl ?? "",
        enableInvoiceFooter: setting.enableInvoiceFooter,
        invoiceFooterUrl: setting.invoiceFooterUrl ?? "",
        enableDirectorName: setting.enableDirectorName,
        directorName: setting.directorName ?? "",
      }}
    />
  );
}
