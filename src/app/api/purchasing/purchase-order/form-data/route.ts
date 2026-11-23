import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

import { RecordStatus } from "@/lib/status";
export async function GET() {
  try {
    const [
      customers,
      companies,
      employees,
      workOrders,
      suppliers,
      currencies,
      taxes,
      uoms,
      materials,
      purchaseRequisitions,
      mainProcesses,
      processProfiles,
      paymentTerms,
    ] =await Promise.all([
      prisma.customerProfile.findMany({
        where: { status: RecordStatus.Active },
        select: {
          id: true,
          customerName: true,
          gstin: true,
          pan: true,
          placeOfSupply: true,
          addresses: {
            where: { status: RecordStatus.Active },
            select: { id: true, address: true, state: true, isDefault: true },
          },
          contactPersons: {
            where: { status: RecordStatus.Active },
            select: { id: true, contactPersonName: true, telNo: true, faxNo: true, email: true, isDefault: true },
          },
        },
        orderBy: { customerName: "asc" },
      }),
      prisma.companyProfile.findMany({
        where: { status: "Active" },
        select: { id: true, companyName: true, allowPoForWo: true, address: true, gstRegistrationNo: true, phoneNo: true, faxNo: true, email: true },
        orderBy: { companyName: "asc" },
      }),
      prisma.employee.findMany({
        where: { status: RecordStatus.Active },
        select: { id: true, name: true, email: true, code: true, designation: true },
        orderBy: { name: "asc" },
      }),
      prisma.workOrder.findMany({
        where: {
          status: {
            notIn: ["Void", "Cancelled"],
          },
        },
        select: { 
          workOrderNo: true, 
          jobDescription: true,
          customerId: true,
          inProcesses: {
            include: {
              routingProcesses: {
                include: {
                  mainProcess: true,
                  routingProcess: true
                }
              }
            }
          }
        },
        orderBy: { workOrderNo: "desc" },
      }),
      prisma.supplierProfile.findMany({
        where: { status: "Active" },
        include: {
          contactPersons: {
            where: { status: "Active" },
            select: { id: true, contactPersonName: true, telNo: true, faxNo: true, mobileNo: true, email: true, isDefault: true },
          },
        },
        orderBy: { supplierName: "asc" },
      }),
      prisma.currency.findMany({
        where: { status: "Active" },
        select: { id: true, code: true, name: true, exchangeRate: true, isDefault: true },
        orderBy: { code: "asc" },
      }),
      prisma.taxProfile.findMany({
        where: { status: "Active" },
        select: { id: true, taxType: true, taxRate: true },
        orderBy: { taxType: "asc" },
      }),
      prisma.uomProfile.findMany({
        where: { status: "Active" },
        select: { id: true, uomName: true },
        orderBy: { uomName: "asc" },
      }),
      prisma.materialProfile.findMany({
        where: { status: "Active" },
        select: { id: true, partNo: true, description: true, shape: true, size: true, imageUrl: true },
        orderBy: { description: "asc" },
      }),
      prisma.purchaseRequisition.findMany({
        where: {
          status: "Submitted", // Only submitted PRs can be converted to POs? Or Approved? Assuming Submitted based on previous schema comments.
        },
        include: {
          items: {
            include: {
              uom: true,
              materialProfile: true,
            },
          },
        },
        orderBy: { prNo: "desc" },
      }),
      prisma.mainProcess.findMany({
        where: { status: "Active" },
        select: { id: true, process: true },
        orderBy: { process: "asc" },
      }),
      prisma.processProfile.findMany({
        where: { status: "Active" },
        select: { id: true, routingProcess: true, mainProcessId: true, costPerMinute: true },
        orderBy: { routingProcess: "asc" },
      }),
      prisma.paymentTermProfile.findMany({
        where: { status: "Active" },
        select: { id: true, name: true, days: true },
        orderBy: { name: "asc" },
      }),
    ]);

    // Only employees whose designation is Procurement may be picked as Purchaser.
    // `employees` stays the full list so existing POs can still show their purchaser.
    const purchasers = employees.filter(
      (e) => e.designation?.trim().toLowerCase() === "procurement",
    );
    const currentEmployeeId = await resolveCurrentEmployeeId(purchasers);

    return NextResponse.json({
      currentEmployeeId,
      customers,
      companies,
      employees,
      purchasers,
      workOrders,
      suppliers,
      currencies,
      taxes,
      uoms,
      materials,
      purchaseRequisitions,
      mainProcesses,
      processProfiles,
      paymentTerms,
    });
  } catch (e: any) {
    console.error("PO form-data error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// Purchaser defaults to the logged-in user's employee record (spec: "default login").
// Prefer the explicitly linked employeeId, else match on email. Only returns an
// id that is in the active-employee list, so the dropdown can actually select it.
// The link is read from the User row, not the JWT, because the token's employeeId
// is frozen at sign-in and would miss a link made later.
async function resolveCurrentEmployeeId(employees: { id: string; email: string }[]) {
  try {
    const session = await auth();
    if (!session?.user?.id) return null;
    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { employeeId: true, email: true },
    });
    if (!user) return null;
    if (user.employeeId && employees.some((e) => e.id === user.employeeId)) return user.employeeId;
    const email = user.email?.trim().toLowerCase();
    if (!email) return null;
    return employees.find((e) => e.email?.trim().toLowerCase() === email)?.id ?? null;
  } catch {
    return null;
  }
}
