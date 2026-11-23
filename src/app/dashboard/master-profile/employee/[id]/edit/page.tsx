import { notFound } from "next/navigation";
import { getEmployeeById } from "@/lib/employees";
import EmployeeForm from "../../components/EmployeeForm";
import { getEmployeeFormOptions } from "../../components/form-options";

export const dynamic = "force-dynamic";

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [employee, { designations, roles }] = await Promise.all([getEmployeeById(id), getEmployeeFormOptions()]);
  if (!employee) notFound();
  return <EmployeeForm employee={employee} designations={designations} roles={roles} />;
}
