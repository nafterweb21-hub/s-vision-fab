// Timesheet time maths, shared by every path that closes a production timesheet.
//
//   wall-clock  = timeOut − timeIn
//   idle        = all paused time (Pause → Resume intervals, plus a pause still open at close)
//   totalMinutes = wall-clock − idle   ← the time actually spent working on the job
//
// `totalIdleMinutes` is kept alongside so reports can still show how long a job sat paused.

type Decimalish = { toString(): string } | number | string | null | undefined;

const round2 = (n: number) => Math.round(n * 100) / 100;

export type ClosableSheet = {
  timeIn: Date | null;
  totalIdleMinutes?: Decimalish;
  isPaused?: boolean;
  lastPauseTime?: Date | null;
};

/** Minutes worked and minutes idle for a timesheet closed at `timeOut`. */
export function closedSheetMinutes(ts: ClosableSheet, timeOut: Date) {
  let idle = Number(ts.totalIdleMinutes ?? 0) || 0;
  // Closed while still paused: that last pause never got a Resume, so count it here.
  if (ts.isPaused && ts.lastPauseTime) {
    idle += Math.max(0, (timeOut.getTime() - ts.lastPauseTime.getTime()) / 60000);
  }
  if (!ts.timeIn) return { totalMinutes: null, totalIdleMinutes: round2(idle) };
  const wall = Math.max(0, (timeOut.getTime() - ts.timeIn.getTime()) / 60000);
  idle = Math.min(idle, wall);
  return { totalMinutes: round2(wall - idle), totalIdleMinutes: round2(idle) };
}
