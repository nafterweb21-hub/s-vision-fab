-- One-time backfill: "totalMinutes" used to be stored as raw scan-in → scan-out time, so paused
-- (idle) time was counted inside it. It now means worked time = wall-clock − idle.
--
-- Safe to re-run: it only touches rows whose "totalMinutes" still equals the raw wall-clock
-- (within 0.05 min), i.e. rows that have not been corrected yet.
--
-- Run on the server:
--   sudo -u postgres psql -d vision_one -v ON_ERROR_STOP=1 -1 -f fix_timesheet_worked_minutes.sql

UPDATE "ProductionTimesheet"
SET "totalMinutes"     = ROUND(GREATEST(0, "totalMinutes" - COALESCE("totalIdleMinutes", 0)), 2),
    "totalIdleMinutes" = ROUND(LEAST(COALESCE("totalIdleMinutes", 0), "totalMinutes"), 2)
WHERE "timeIn" IS NOT NULL
  AND "timeOut" IS NOT NULL
  AND "totalMinutes" IS NOT NULL
  AND COALESCE("totalIdleMinutes", 0) > 0
  AND ABS("totalMinutes" - EXTRACT(EPOCH FROM ("timeOut" - "timeIn")) / 60) < 0.05;
