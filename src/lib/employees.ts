import { prisma } from "@/lib/prisma";
import type { Employee as EmployeeRow } from "@/generated/prisma";

import { RecordStatus } from "@/lib/status";
export interface Employee {
  id: string;
  code: string;
  name: string;
  aadharNumber: string;
  designation: string | null;
  email: string;
  mobileNo: string | null;
  gender: string | null;
  doj: string | null;
  employmentType: string | null;
  status: string;
  roleProfileId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeInput {
  code: string;
  name: string;
  aadharNumber: string;
  designation?: string;
  email: string;
  mobileNo?: string;
  gender?: string;
  doj?: string;
  employmentType?: string;
  status?: string;
  roleProfileId?: string | null;
}

function toEmployee(emp: EmployeeRow): Employee {
  return {
    id: emp.id,
    code: emp.code,
    name: emp.name,
    aadharNumber: emp.aadharNumber ?? "",
    designation: emp.designation,
    email: emp.email,
    mobileNo: emp.mobileNo,
    gender: emp.gender,
    doj: emp.doj ? new Date(emp.doj).toISOString().split('T')[0] : null,
    employmentType: emp.employmentType,
    status: emp.status,
    roleProfileId: emp.roleProfileId ?? null,
    createdAt: emp.createdAt.toISOString(),
    updatedAt: emp.updatedAt.toISOString(),
  };
}

export async function getEmployees(): Promise<Employee[]> {
  const rows = await prisma.employee.findMany({ orderBy: { code: "asc" } });
  return rows.map(toEmployee);
}

export async function getEmployeeById(id: string): Promise<Employee | null> {
  const emp = await prisma.employee.findUnique({ where: { id } });
  return emp ? toEmployee(emp) : null;
}

export const EMPLOYMENT_TYPES = ["Citizen", "PR", "Employment Pass", "S Pass", "Work Permit"] as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trims text fields and enforces the spec rules shared by create and update. Throws on invalid input. */
function clean<T extends Partial<EmployeeInput>>(data: T, partial: boolean): T {
  const out: Record<string, unknown> = { ...data };
  for (const k of ["code", "name", "aadharNumber", "designation", "email", "mobileNo", "gender", "employmentType"] as const) {
    if (typeof out[k] === "string") out[k] = (out[k] as string).trim();
  }
  const required: [keyof EmployeeInput, string][] = [
    ["code", "Employee Code"],
    ["name", "Employee Name"],
    ["aadharNumber", "Aadhar Number"],
    ["email", "Email"],
  ];
  for (const [k, label] of required) {
    if ((!partial || out[k] !== undefined) && !out[k]) throw new Error(`${label} is required.`);
  }
  if (typeof out.email === "string" && out.email && !EMAIL_RE.test(out.email)) throw new Error("Email is not a valid address.");
  if (out.gender && !["Male", "Female"].includes(out.gender as string)) throw new Error("Gender must be Male or Female.");
  if (out.employmentType && !(EMPLOYMENT_TYPES as readonly string[]).includes(out.employmentType as string)) {
    throw new Error("Invalid Employment Type.");
  }
  if (out.status !== undefined && out.status !== RecordStatus.Active && out.status !== RecordStatus.Inactive) {
    throw new Error("Status must be Active or Inactive.");
  }
  return out as T;
}

export async function createEmployee(input: EmployeeInput): Promise<Employee> {
  const data = clean(input, false);
  const existingCode = await prisma.employee.findUnique({ where: { code: data.code } });
  if (existingCode) throw new Error(`Employee Code "${data.code}" already exists.`);

  const existingAadhar = await prisma.employee.findUnique({ where: { aadharNumber: data.aadharNumber } });
  if (existingAadhar) throw new Error(`Aadhar Number "${data.aadharNumber}" already exists.`);

  const emp = await prisma.employee.create({
    data: {
      code: data.code,
      name: data.name,
      aadharNumber: data.aadharNumber,
      designation: data.designation || null,
      email: data.email,
      mobileNo: data.mobileNo || null,
      gender: data.gender || null,
      doj: data.doj ? new Date(data.doj) : null,
      employmentType: data.employmentType || null,
      status: data.status || RecordStatus.Active,
      roleProfileId: data.roleProfileId || null,
    },
  });
  return toEmployee(emp);
}

export async function updateEmployee(id: string, input: Partial<EmployeeInput>): Promise<Employee> {
  const data = clean(input, true);
  const existing = await prisma.employee.findUnique({ where: { id } });
  if (!existing) throw new Error("Employee not found");

  if (data.name !== undefined && data.name !== existing.name) {
    throw new Error("Employee Name is immutable and cannot be changed once saved.");
  }

  if (data.code !== undefined && data.code.toLowerCase() !== existing.code.toLowerCase()) {
    const dup = await prisma.employee.findFirst({
      where: { code: data.code, NOT: { id } },
    });
    if (dup) throw new Error(`Employee Code "${data.code}" already in use.`);
  }
  if (data.aadharNumber !== undefined && data.aadharNumber?.toLowerCase() !== existing.aadharNumber?.toLowerCase()) {
    const dup = await prisma.employee.findFirst({
      where: { aadharNumber: data.aadharNumber, NOT: { id } },
    });
    if (dup) throw new Error(`Aadhar Number "${data.aadharNumber}" already in use.`);
  }

  const emp = await prisma.employee.update({
    where: { id },
    data: {
      code: data.code,
      ...(data.aadharNumber !== undefined ? { aadharNumber: data.aadharNumber } : {}),
      designation: data.designation,
      email: data.email,
      mobileNo: data.mobileNo,
      gender: data.gender,
      ...(data.doj !== undefined ? { doj: data.doj ? new Date(data.doj) : null } : {}),
      employmentType: data.employmentType,
      status: data.status,
      ...(data.roleProfileId !== undefined ? { roleProfileId: data.roleProfileId || null } : {}),
    },
  });
  return toEmployee(emp);
}


