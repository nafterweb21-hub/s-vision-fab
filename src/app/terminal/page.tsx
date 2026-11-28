import TerminalClient from "./components/TerminalClient";
import { getTerminalSupportData, getTerminalActiveSessions, getTerminalRecentCompletes, getAvailableSessions } from "./actions";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function TerminalPage() {
  const support = await getTerminalSupportData();
  let session = null;
  try {
    session = await auth();
  } catch (error) {
    console.error("Auth error in TerminalPage:", error);
  }
  
  let loggedInEmployee = null;
  let initialSessions: any[] = [];
  let initialRecentCompletes: any[] = [];
  
  if (session?.user) {
    if (session.user.employeeId) {
      // Look up by explicitly linked employeeId
      loggedInEmployee = await prisma.employee.findUnique({
        where: { id: session.user.employeeId },
        select: { id: true, name: true, code: true }
      });
    }

    // Auto-link by email if not linked yet
    if (!loggedInEmployee && session.user.email) {
      const match = await prisma.employee.findFirst({
        where: { email: session.user.email }
      });
      if (match) {
        await prisma.user.update({
          where: { id: session.user.id },
          data: { employeeId: match.id }
        });
        loggedInEmployee = { id: match.id, name: match.name, code: match.code };
      }
    }

    // Ultimate fallback to show the user's name
    if (!loggedInEmployee) {
      loggedInEmployee = {
        id: session.user.id,
        name: session.user.name || session.user.email || "Unknown",
        code: "UNLINKED_USER"
      };
    }
  }

  // A worker sees only their own active sessions and recent completes; admins (even when linked
  // to an employee) and unlinked shared-kiosk accounts see everyone's.
  const isAdmin = session?.user?.role === "ADMIN";
  // Admin → Users switch: see every open step regardless of designation, and pick the operator to start it.
  const seeAll =
    isAdmin &&
    !!(await prisma.user.findUnique({ where: { id: session!.user!.id }, select: { terminalSeeAll: true } }))?.terminalSeeAll;
  const scopeEmployeeId =
    !isAdmin && loggedInEmployee && loggedInEmployee.code !== "UNLINKED_USER" ? loggedInEmployee.id : undefined;
  initialSessions = await getTerminalActiveSessions(scopeEmployeeId);
  initialRecentCompletes = await getTerminalRecentCompletes(10, scopeEmployeeId);
  const completedTotal = await prisma.productionTimesheet.count({
    where: { timeOut: { not: null }, ...(scopeEmployeeId ? { employeeId: scopeEmployeeId } : {}) },
  });
  const initialAvailable = await getAvailableSessions();

  return (
    <TerminalClient 
      support={JSON.parse(JSON.stringify(support))} 
      loggedInEmployee={loggedInEmployee ? JSON.parse(JSON.stringify(loggedInEmployee)) : null}
      initialSessions={initialSessions}
      initialRecentCompletes={initialRecentCompletes}
      initialAvailable={initialAvailable}
      completedTotal={completedTotal}
      seeAll={seeAll}
    />
  );
}
