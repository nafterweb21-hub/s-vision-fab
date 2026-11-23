import { getApprovalBands } from "@/lib/approval-levels";
import ApprovalLevelList from "./components/ApprovalLevelList";

export const dynamic = "force-dynamic";

export default async function ApprovalLevelProfilePage() {
  return <ApprovalLevelList bands={await getApprovalBands()} />;
}
