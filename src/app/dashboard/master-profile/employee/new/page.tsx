import EmployeeForm from "../components/EmployeeForm";
import { getEmployeeFormOptions } from "../components/form-options";

export const dynamic = "force-dynamic";

export default async function NewEmployeePage() {
  const { designations, roles } = await getEmployeeFormOptions();
  return <EmployeeForm designations={designations} roles={roles} />;
}
