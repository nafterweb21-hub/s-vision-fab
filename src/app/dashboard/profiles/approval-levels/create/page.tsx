import { getApprovalUsers } from "@/lib/approval-levels";
import { APPROVAL_MODULES } from "@/lib/approval-level-options";
import ApprovalLevelForm from "../components/ApprovalLevelForm";

export const dynamic = "force-dynamic";

export default async function CreateApprovalLevelPage({ searchParams }: { searchParams: Promise<{ module?: string }> }) {
  const { module } = await searchParams;
  const initialModule = (APPROVAL_MODULES as readonly string[]).includes(module ?? "") ? module : undefined;
  return <ApprovalLevelForm users={await getApprovalUsers()} initialModule={initialModule} />;
}
