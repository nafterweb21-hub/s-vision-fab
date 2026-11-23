import { getPrintSetting } from "@/lib/print-settings";
import PrintSettingsForm from "../_components/PrintSettingsForm";

export const dynamic = "force-dynamic";

export default async function Page() {
  const setting = await getPrintSetting("finance");
  return (
    <PrintSettingsForm
      scope="finance"
      title="Finance Settings"
      description="Printout options for Invoices and Receipts."
      sections={["signature", "background", "footer", "director"]}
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
