import { getPrintSetting } from "@/lib/print-settings";
import PrintSettingsForm from "../_components/PrintSettingsForm";

export const dynamic = "force-dynamic";

export default async function Page() {
  const setting = await getPrintSetting("operations");
  return (
    <PrintSettingsForm
      scope="operations"
      title="Operations Settings"
      description="Printout options for Delivery Orders and Certificates of Conformity."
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
