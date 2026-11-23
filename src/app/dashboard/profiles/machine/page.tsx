import { prisma } from "@/lib/prisma";
import MachineProfileClient, { type MachineRow } from "./MachineProfileClient";

export const dynamic = "force-dynamic";

export default async function MachineProfilePage() {
  const rows = await prisma.machineProfile.findMany({
    orderBy: { machineCode: "asc" },
    include: { _count: { select: { weldingParameters: true, machiningParameters: true, cocs: true } } },
  });

  const machines: MachineRow[] = rows.map(({ _count, createdAt, updatedAt, ...m }) => ({
    ...m,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
    usage: _count.weldingParameters + _count.machiningParameters + _count.cocs,
  }));

  return <MachineProfileClient machines={machines} />;
}
