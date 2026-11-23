import { auth } from "@/lib/auth";
import { getConfirmationOptions, getPendingParameters } from "./actions";
import ClientPage from "./ClientPage";

export const dynamic = "force-dynamic";

export default async function ProcessParameterConfirmationPage() {
  const [session, parameters, options] = await Promise.all([auth(), getPendingParameters(), getConfirmationOptions()]);

  return <ClientPage parameters={parameters} options={options} currentEmployeeId={session?.user?.employeeId ?? null} />;
}
