-- At most one ACTIVE academic year per school.
CREATE UNIQUE INDEX "AcademicYear_schoolId_one_active_key" ON "AcademicYear" ("schoolId") WHERE status = 'ACTIVE';
