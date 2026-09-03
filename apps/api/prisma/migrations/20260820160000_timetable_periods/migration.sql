-- Periods can be deactivated without deleting historical timetable rows.
ALTER TABLE "PeriodDefinition" ADD COLUMN "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE';

-- A teacher cannot have two classes in the same year, weekday, and period.
CREATE UNIQUE INDEX "TimetableSlot_academicYearId_teacherId_weekday_periodId_key"
ON "TimetableSlot" ("academicYearId", "teacherId", "weekday", "periodId");
