import { AttendanceStatus, Role, type Prisma } from "@prisma/client";
import { teacherCanAccessSection } from "../../auth/staffing.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import {
  calendarDateInTimeZone,
  isoDateOnly,
  parseCalendarDate,
} from "../../lib/dates.js";
import { last4 } from "../../lib/mobile.js";
import { writeAudit } from "../audit/service.js";

export const DAILY_ATTENDANCE_STATUSES = ["PRESENT", "ABSENT", "LATE", "EXCUSED"] as const;
export type DailyAttendanceStatus = (typeof DAILY_ATTENDANCE_STATUSES)[number];

const DAILY_STATUS_SET = new Set<string>(DAILY_ATTENDANCE_STATUSES);

type AttendanceActor = {
  schoolId: string;
  actorUserId: string;
  role: Role;
};

export type AttendanceSheetStudent = {
  studentId: string;
  name: string;
  admissionNumber: string;
  status: AttendanceStatus | null;
  attendanceRecordId: string | null;
};

export type AttendanceSheet = {
  date: string;
  academicYear: { id: string; name: string; status: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  canMark: boolean;
  students: AttendanceSheetStudent[];
  summary: {
    total: number;
    marked: number;
    unmarked: number;
    PRESENT: number;
    ABSENT: number;
    LATE: number;
    EXCUSED: number;
    HOLIDAY: number;
  };
};

function parseDailyStatus(status: string): DailyAttendanceStatus {
  if (!DAILY_STATUS_SET.has(status)) {
    throw new AppError(400, "Invalid attendance status", "invalid_status");
  }
  return status as DailyAttendanceStatus;
}

function emptySummary() {
  return {
    total: 0,
    marked: 0,
    unmarked: 0,
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
    EXCUSED: 0,
    HOLIDAY: 0,
  };
}

function summarize(students: AttendanceSheetStudent[]) {
  const summary = emptySummary();
  summary.total = students.length;
  for (const row of students) {
    if (!row.status) {
      summary.unmarked += 1;
      continue;
    }
    summary.marked += 1;
    summary[row.status] += 1;
  }
  return summary;
}

async function assertTeacherMayAccess(
  schoolId: string,
  actorUserId: string,
  role: Role,
  sectionId: string,
  academicYearId: string,
) {
  if (role !== "TEACHER") return;
  const ok = await teacherCanAccessSection(schoolId, actorUserId, sectionId, academicYearId);
  if (!ok) throw new AppError(403, "Forbidden", "forbidden");
}

async function loadPlacement(input: {
  schoolId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  onDate: Date;
  mode: "read" | "write";
}) {
  const year = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, schoolId: input.schoolId },
  });
  if (!year) {
    throw new AppError(400, "Academic year not found", "invalid_academic_year");
  }

  const dateIso = isoDateOnly(input.onDate);
  if (dateIso < isoDateOnly(year.startDate) || dateIso > isoDateOnly(year.endDate)) {
    throw new AppError(400, "Date is outside this academic year", "invalid_date");
  }

  if (input.mode === "write" && year.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }

  const klass = await prisma.class.findFirst({
    where: { id: input.classId, schoolId: input.schoolId },
  });
  if (!klass) {
    throw new AppError(400, "Class not found", "invalid_class");
  }

  const section = await prisma.section.findFirst({
    where: { id: input.sectionId, schoolId: input.schoolId },
    include: { class: { select: { id: true, name: true, status: true } } },
  });
  if (!section) {
    throw new AppError(400, "Section not found", "invalid_section");
  }
  if (section.classId !== input.classId) {
    throw new AppError(400, "Section does not belong to the selected class", "invalid_section");
  }

  if (input.mode === "write") {
    if (klass.status !== "ACTIVE") {
      throw new AppError(400, "This class is not active", "invalid_class");
    }
    if (section.status !== "ACTIVE") {
      throw new AppError(400, "This section is not active", "invalid_section");
    }
  }

  const canMark =
    year.status !== "CLOSED" && klass.status === "ACTIVE" && section.status === "ACTIVE";

  return { year, klass, section, canMark };
}

function enrollmentOnDateWhere(
  schoolId: string,
  academicYearId: string,
  classId: string,
  sectionId: string,
  onDate: Date,
): Prisma.EnrollmentWhereInput {
  return {
    schoolId,
    academicYearId,
    classId,
    sectionId,
    startDate: { lte: onDate },
    OR: [{ endDate: null }, { endDate: { gte: onDate } }],
    student: { deletedAt: null },
  };
}

async function loadEligibleEnrollments(
  schoolId: string,
  academicYearId: string,
  classId: string,
  sectionId: string,
  onDate: Date,
) {
  const rows = await prisma.enrollment.findMany({
    where: enrollmentOnDateWhere(schoolId, academicYearId, classId, sectionId, onDate),
    include: {
      student: { select: { id: true, fullName: true, admissionNumber: true } },
      attendance: { where: { onDate, periodId: null } },
    },
  });

  const byStudent = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    if (!byStudent.has(row.studentId)) byStudent.set(row.studentId, row);
  }

  return [...byStudent.values()].sort((a, b) => {
    const name = a.student.fullName.localeCompare(b.student.fullName);
    if (name !== 0) return name;
    return a.student.admissionNumber.localeCompare(b.student.admissionNumber);
  });
}

function toSheet(input: {
  date: string;
  year: { id: string; name: string; status: string };
  klass: { id: string; name: string };
  section: { id: string; name: string };
  canMark: boolean;
  enrollments: Awaited<ReturnType<typeof loadEligibleEnrollments>>;
}): AttendanceSheet {
  const students: AttendanceSheetStudent[] = input.enrollments.map((row) => ({
    studentId: row.student.id,
    name: row.student.fullName,
    admissionNumber: row.student.admissionNumber,
    status: row.attendance[0]?.status ?? null,
    attendanceRecordId: row.attendance[0]?.id ?? null,
  }));
  return {
    date: input.date,
    academicYear: {
      id: input.year.id,
      name: input.year.name,
      status: input.year.status,
    },
    class: { id: input.klass.id, name: input.klass.name },
    section: { id: input.section.id, name: input.section.name },
    canMark: input.canMark,
    students,
    summary: summarize(students),
  };
}

export async function listAttendanceClasses(actor: AttendanceActor, academicYearId?: string) {
  const school = await prisma.school.findUniqueOrThrow({
    where: { id: actor.schoolId },
    select: { timezone: true },
  });
  const today = calendarDateInTimeZone(school.timezone);

  if (actor.role === "ADMIN") {
    const sections = await prisma.section.findMany({
      where: { schoolId: actor.schoolId },
      include: { class: { select: { id: true, name: true } } },
    });
    const classes = sections
      .map((section) => ({
        academicYearId: academicYearId ?? null,
        classId: section.class.id,
        className: section.class.name,
        sectionId: section.id,
        sectionName: section.name,
      }))
      .sort((a, b) => {
        const klass = a.className.localeCompare(b.className);
        if (klass !== 0) return klass;
        return a.sectionName.localeCompare(b.sectionName);
      });
    return { today, classes };
  }

  const teacher = await prisma.teacher.findFirst({
    where: {
      schoolId: actor.schoolId,
      userId: actor.actorUserId,
      status: "ACTIVE",
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!teacher) {
    return { today, classes: [] as Array<{
      academicYearId: string | null;
      classId: string;
      className: string;
      sectionId: string;
      sectionName: string;
    }> };
  }

  const yearFilter = academicYearId ? { academicYearId } : {};
  const [assignments, classTeacherRows] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: { schoolId: actor.schoolId, teacherId: teacher.id, ...yearFilter },
      select: {
        academicYearId: true,
        sectionId: true,
        section: {
          select: {
            name: true,
            class: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.sectionClassTeacher.findMany({
      where: { schoolId: actor.schoolId, teacherId: teacher.id, ...yearFilter },
      select: {
        academicYearId: true,
        sectionId: true,
        section: {
          select: {
            name: true,
            class: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  const seen = new Set<string>();
  const classes: Array<{
    academicYearId: string | null;
    classId: string;
    className: string;
    sectionId: string;
    sectionName: string;
  }> = [];

  for (const row of [...assignments, ...classTeacherRows]) {
    const key = `${row.academicYearId}:${row.sectionId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    classes.push({
      academicYearId: row.academicYearId,
      classId: row.section.class.id,
      className: row.section.class.name,
      sectionId: row.sectionId,
      sectionName: row.section.name,
    });
  }

  classes.sort((a, b) => {
    const klass = a.className.localeCompare(b.className);
    if (klass !== 0) return klass;
    return a.sectionName.localeCompare(b.sectionName);
  });

  return { today, classes };
}

export async function getAttendanceSheet(input: AttendanceActor & {
  academicYearId: string;
  classId: string;
  sectionId: string;
  date: string;
}): Promise<AttendanceSheet> {
  await assertTeacherMayAccess(
    input.schoolId,
    input.actorUserId,
    input.role,
    input.sectionId,
    input.academicYearId,
  );

  const onDate = parseCalendarDate(input.date, "Date must be a valid calendar date (YYYY-MM-DD)");
  const placement = await loadPlacement({
    schoolId: input.schoolId,
    academicYearId: input.academicYearId,
    classId: input.classId,
    sectionId: input.sectionId,
    onDate,
    mode: "read",
  });

  const enrollments = await loadEligibleEnrollments(
    input.schoolId,
    input.academicYearId,
    input.classId,
    input.sectionId,
    onDate,
  );

  return toSheet({
    date: isoDateOnly(onDate),
    year: placement.year,
    klass: placement.klass,
    section: placement.section,
    // Only teachers take/edit routine attendance; admins monitor and use admin-correction.
    canMark: placement.canMark && input.role === "TEACHER",
    enrollments,
  });
}

export async function saveAttendanceSheet(input: AttendanceActor & {
  academicYearId: string;
  classId: string;
  sectionId: string;
  date: string;
  records: Array<{ studentId: string; status: string }>;
  reason?: string;
}): Promise<AttendanceSheet> {
  if (input.role !== "TEACHER") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  await assertTeacherMayAccess(
    input.schoolId,
    input.actorUserId,
    input.role,
    input.sectionId,
    input.academicYearId,
  );

  const onDate = parseCalendarDate(input.date, "Date must be a valid calendar date (YYYY-MM-DD)");
  const placement = await loadPlacement({
    schoolId: input.schoolId,
    academicYearId: input.academicYearId,
    classId: input.classId,
    sectionId: input.sectionId,
    onDate,
    mode: "write",
  });
  if (!placement.canMark) {
    throw new AppError(400, "Attendance cannot be marked for this class", "invalid_class");
  }

  const seen = new Set<string>();
  const parsed = input.records.map((row) => {
    if (seen.has(row.studentId)) {
      throw new AppError(400, "Duplicate student in attendance sheet", "invalid_student");
    }
    seen.add(row.studentId);
    return { studentId: row.studentId, status: parseDailyStatus(row.status) };
  });

  const enrollments = await loadEligibleEnrollments(
    input.schoolId,
    input.academicYearId,
    input.classId,
    input.sectionId,
    onDate,
  );
  const byStudent = new Map(enrollments.map((row) => [row.studentId, row]));

  for (const row of parsed) {
    if (!byStudent.has(row.studentId)) {
      throw new AppError(
        400,
        "Student was not enrolled in this class on the selected date",
        "invalid_student",
      );
    }
  }

  const classNameSnap = placement.section.class.name;
  const sectionNameSnap = placement.section.name;

  await prisma.$transaction(async (tx) => {
    for (const row of parsed) {
      const enrollment = byStudent.get(row.studentId);
      if (!enrollment) {
        throw new AppError(400, "Student was not enrolled in this class on the selected date", "invalid_student");
      }

      const existing = enrollment.attendance[0]
        ? await tx.attendanceRecord.findFirst({
            where: { id: enrollment.attendance[0].id },
          })
        : await tx.attendanceRecord.findFirst({
            where: { enrollmentId: enrollment.id, onDate, periodId: null },
          });

      if (!existing) {
        const created = await tx.attendanceRecord.create({
          data: {
            schoolId: input.schoolId,
            academicYearId: input.academicYearId,
            enrollmentId: enrollment.id,
            onDate,
            status: row.status,
            classNameSnap,
            sectionNameSnap,
            markedByUserId: input.actorUserId,
          },
        });
        await tx.attendanceRevision.create({
          data: {
            recordId: created.id,
            fromStatus: null,
            toStatus: row.status,
            actorUserId: input.actorUserId,
            reason: input.reason,
          },
        });
        await writeAudit(
          {
            schoolId: input.schoolId,
            actorUserId: input.actorUserId,
            action: "attendance.marked",
            entityType: "AttendanceRecord",
            entityId: created.id,
            metadata: {
              studentId: row.studentId,
              onDate: isoDateOnly(onDate),
              status: row.status,
            },
          },
          { auditLog: tx.auditLog },
        );
        continue;
      }

      if (existing.status === row.status) continue;

      await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: { status: row.status, markedByUserId: input.actorUserId },
      });
      await tx.attendanceRevision.create({
        data: {
          recordId: existing.id,
          fromStatus: existing.status,
          toStatus: row.status,
          actorUserId: input.actorUserId,
          reason: input.reason,
        },
      });
      await writeAudit(
        {
          schoolId: input.schoolId,
          actorUserId: input.actorUserId,
          action: "attendance.revise",
          entityType: "AttendanceRecord",
          entityId: existing.id,
          metadata: {
            studentId: row.studentId,
            onDate: isoDateOnly(onDate),
            from: existing.status,
            to: row.status,
          },
        },
        { auditLog: tx.auditLog },
      );
    }
  });

  return getAttendanceSheet(input);
}

/**
 * Controlled administrative correction of an existing daily attendance record.
 * ADMIN only (school-scoped). Reason required. Teachers use PUT /attendance/sheet.
 */
export async function adminCorrectAttendance(
  actor: AttendanceActor,
  input: { attendanceRecordId: string; status: string; reason: string },
) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const reason = input.reason.trim();
  if (reason.length < 2) {
    throw new AppError(400, "A correction reason is required", "invalid_reason");
  }
  if (reason.length > 200) {
    throw new AppError(400, "Reason must be at most 200 characters", "invalid_reason");
  }

  const nextStatus = parseDailyStatus(input.status);

  const record = await prisma.attendanceRecord.findFirst({
    where: {
      id: input.attendanceRecordId,
      schoolId: actor.schoolId,
      periodId: null,
    },
    include: {
      enrollment: { select: { sectionId: true, academicYearId: true, studentId: true } },
    },
  });
  if (!record) {
    throw new AppError(404, "Not found", "not_found");
  }

  if (record.status === nextStatus) {
    return {
      attendanceRecord: {
        id: record.id,
        studentId: record.enrollment.studentId,
        status: record.status,
        onDate: isoDateOnly(record.onDate),
      },
    };
  }

  const year = await prisma.academicYear.findFirst({
    where: { id: record.academicYearId, schoolId: actor.schoolId },
    select: { status: true },
  });
  if (year?.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendanceRecord.update({
      where: { id: record.id },
      data: { status: nextStatus, markedByUserId: actor.actorUserId },
    });
    await tx.attendanceRevision.create({
      data: {
        recordId: record.id,
        fromStatus: record.status,
        toStatus: nextStatus,
        actorUserId: actor.actorUserId,
        reason,
      },
    });
    await writeAudit(
      {
        schoolId: actor.schoolId,
        actorUserId: actor.actorUserId,
        action: "attendance.admin_correct",
        entityType: "AttendanceRecord",
        entityId: record.id,
        metadata: {
          studentId: record.enrollment.studentId,
          onDate: isoDateOnly(record.onDate),
          from: record.status,
          to: nextStatus,
        },
      },
      { auditLog: tx.auditLog },
    );
  });

  return {
    attendanceRecord: {
      id: record.id,
      studentId: record.enrollment.studentId,
      status: nextStatus,
      onDate: isoDateOnly(record.onDate),
    },
  };
}

/** Legacy enrollment-id mark path; same daily rules as the sheet API. */
export async function markDaily(input: AttendanceActor & {
  academicYearId: string;
  sectionId: string;
  onDate: string;
  entries: Array<{ enrollmentId: string; status: AttendanceStatus }>;
  reason?: string;
}) {
  const section = await prisma.section.findFirst({
    where: { id: input.sectionId, schoolId: input.schoolId },
    select: { classId: true },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");

  const onDate = parseCalendarDate(input.onDate, "Date must be a valid calendar date (YYYY-MM-DD)");
  const enrollments = await loadEligibleEnrollments(
    input.schoolId,
    input.academicYearId,
    section.classId,
    input.sectionId,
    onDate,
  );
  const byId = new Map(enrollments.map((row) => [row.id, row]));

  const records = input.entries.map((entry) => {
    const enrollment = byId.get(entry.enrollmentId);
    if (!enrollment) {
      throw new AppError(
        400,
        "Student was not enrolled in this class on the selected date",
        "invalid_student",
      );
    }
    return { studentId: enrollment.studentId, status: entry.status };
  });

  return saveAttendanceSheet({
    schoolId: input.schoolId,
    actorUserId: input.actorUserId,
    role: input.role,
    academicYearId: input.academicYearId,
    classId: section.classId,
    sectionId: input.sectionId,
    date: isoDateOnly(onDate),
    records,
    reason: input.reason,
  });
}

export async function registerForSection(
  actor: AttendanceActor,
  sectionId: string,
  academicYearId: string,
  onDate: string,
) {
  const section = await prisma.section.findFirst({
    where: { id: sectionId, schoolId: actor.schoolId },
    select: { classId: true },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");
  return getAttendanceSheet({
    ...actor,
    academicYearId,
    classId: section.classId,
    sectionId,
    date: onDate,
  });
}

export async function myAttendance(schoolId: string, userId: string) {
  const student = await prisma.student.findFirst({
    where: { schoolId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!student) return { records: [] as never[], summary: emptySummary() };

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: student.id, schoolId },
    select: { id: true },
  });
  const records = await prisma.attendanceRecord.findMany({
    where: { enrollmentId: { in: enrollments.map((e) => e.id) }, periodId: null },
    orderBy: { onDate: "desc" },
    take: 180,
    select: {
      id: true,
      onDate: true,
      status: true,
      classNameSnap: true,
      sectionNameSnap: true,
      academicYearId: true,
      academicYear: { select: { id: true, name: true } },
    },
  });

  const summary = emptySummary();
  summary.total = records.length;
  summary.marked = records.length;
  for (const row of records) {
    summary[row.status] += 1;
  }
  const counted = summary.PRESENT + summary.ABSENT + summary.LATE + summary.EXCUSED + summary.HOLIDAY;
  const percentage = counted === 0 ? null : Math.round((summary.PRESENT / counted) * 1000) / 10;

  return {
    records: records.map((row) => ({
      id: row.id,
      date: isoDateOnly(row.onDate),
      status: row.status,
      className: row.classNameSnap,
      sectionName: row.sectionNameSnap,
      academicYearId: row.academicYearId,
      academicYearName: row.academicYear.name,
    })),
    summary: { ...summary, percentage },
  };
}

export type AttendanceRevisionListItem = {
  id: string;
  attendanceRecordId: string;
  date: string;
  fromStatus: AttendanceStatus | null;
  toStatus: AttendanceStatus;
  reason: string | null;
  createdAt: string;
  student: {
    id: string;
    fullName: string;
    admissionNumber: string;
  };
  className: string;
  sectionName: string;
  sectionId: string;
  academicYearId: string;
  actor: {
    userId: string;
    fullName: string | null;
    mobileLast4: string;
  };
};

async function teacherAuthorizedSectionYears(
  schoolId: string,
  actorUserId: string,
): Promise<Array<{ academicYearId: string; sectionId: string }>> {
  const teacher = await prisma.teacher.findFirst({
    where: { schoolId, userId: actorUserId, status: "ACTIVE", deletedAt: null },
    select: { id: true },
  });
  if (!teacher) return [];

  const [assignments, classTeacherRows] = await Promise.all([
    prisma.teacherAssignment.findMany({
      where: { schoolId, teacherId: teacher.id },
      select: { academicYearId: true, sectionId: true },
    }),
    prisma.sectionClassTeacher.findMany({
      where: { schoolId, teacherId: teacher.id },
      select: { academicYearId: true, sectionId: true },
    }),
  ]);

  const seen = new Set<string>();
  const pairs: Array<{ academicYearId: string; sectionId: string }> = [];
  for (const row of [...assignments, ...classTeacherRows]) {
    const key = `${row.academicYearId}:${row.sectionId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ academicYearId: row.academicYearId, sectionId: row.sectionId });
  }
  return pairs;
}

/** Read-only attendance change history. School scope always from auth membership. */
export async function listAttendanceRevisions(
  actor: AttendanceActor,
  query: {
    attendanceRecordId?: string;
    studentId?: string;
    actorUserId?: string;
    sectionId?: string;
    fromDate?: string;
    toDate?: string;
    cursor?: string;
    take?: number;
  } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 50);

  const onDateFilter: Prisma.DateTimeFilter | undefined =
    query.fromDate || query.toDate
      ? {
          ...(query.fromDate ? { gte: parseCalendarDate(query.fromDate) } : {}),
          ...(query.toDate ? { lte: parseCalendarDate(query.toDate) } : {}),
        }
      : undefined;

  let teacherSectionOr: Prisma.AttendanceRecordWhereInput[] | undefined;
  if (actor.role === "TEACHER") {
    const pairs = await teacherAuthorizedSectionYears(actor.schoolId, actor.actorUserId);
    const scoped = query.sectionId
      ? pairs.filter((p) => p.sectionId === query.sectionId)
      : pairs;
    if (query.sectionId && scoped.length === 0) {
      throw new AppError(403, "Forbidden", "forbidden");
    }
    if (scoped.length === 0) {
      return { revisions: [] as AttendanceRevisionListItem[], nextCursor: null };
    }
    teacherSectionOr = scoped.map((p) => ({
      academicYearId: p.academicYearId,
      enrollment: { sectionId: p.sectionId, schoolId: actor.schoolId },
    }));
  }

  const recordWhere: Prisma.AttendanceRecordWhereInput = {
    schoolId: actor.schoolId,
    ...(query.attendanceRecordId ? { id: query.attendanceRecordId } : {}),
    ...(onDateFilter ? { onDate: onDateFilter } : {}),
    ...(query.studentId || (query.sectionId && actor.role === "ADMIN")
      ? {
          enrollment: {
            schoolId: actor.schoolId,
            ...(query.studentId ? { studentId: query.studentId } : {}),
            ...(query.sectionId && actor.role === "ADMIN" ? { sectionId: query.sectionId } : {}),
          },
        }
      : {}),
    ...(teacherSectionOr ? { OR: teacherSectionOr } : {}),
    // Teacher + studentId: also constrain enrollment.studentId alongside OR
    ...(actor.role === "TEACHER" && query.studentId
      ? {
          enrollment: {
            schoolId: actor.schoolId,
            studentId: query.studentId,
          },
        }
      : {}),
  };

  const where: Prisma.AttendanceRevisionWhereInput = {
    record: recordWhere,
    ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
  };

  const rows = await prisma.attendanceRevision.findMany({
    where,
    include: {
      actor: {
        select: {
          id: true,
          mobileNumber: true,
          teacherProfiles: {
            where: { schoolId: actor.schoolId, deletedAt: null },
            select: { fullName: true },
            take: 1,
          },
        },
      },
      record: {
        select: {
          id: true,
          onDate: true,
          classNameSnap: true,
          sectionNameSnap: true,
          academicYearId: true,
          enrollment: {
            select: {
              sectionId: true,
              student: {
                select: { id: true, fullName: true, admissionNumber: true },
              },
            },
          },
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;

  const revisions: AttendanceRevisionListItem[] = page.map((row) => ({
    id: row.id,
    attendanceRecordId: row.recordId,
    date: isoDateOnly(row.record.onDate),
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    student: {
      id: row.record.enrollment.student.id,
      fullName: row.record.enrollment.student.fullName,
      admissionNumber: row.record.enrollment.student.admissionNumber,
    },
    className: row.record.classNameSnap,
    sectionName: row.record.sectionNameSnap,
    sectionId: row.record.enrollment.sectionId,
    academicYearId: row.record.academicYearId,
    actor: {
      userId: row.actor.id,
      fullName: row.actor.teacherProfiles[0]?.fullName ?? null,
      mobileLast4: last4(row.actor.mobileNumber),
    },
  }));

  return {
    revisions,
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}
