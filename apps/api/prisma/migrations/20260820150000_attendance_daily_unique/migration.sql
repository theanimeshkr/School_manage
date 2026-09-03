-- PostgreSQL unique indexes treat NULLs as distinct, so (enrollmentId, onDate, periodId)
-- does not prevent duplicate daily (period-less) attendance rows. Enforce one daily
-- record per enrollment per calendar date.
CREATE UNIQUE INDEX "AttendanceRecord_enrollmentId_onDate_daily_key"
ON "AttendanceRecord" ("enrollmentId", "onDate")
WHERE "periodId" IS NULL;
