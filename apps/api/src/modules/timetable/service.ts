import { Prisma, UserStatus, Weekday, type AcademicYearStatus } from "@prisma/client";
import type { Role } from "@prisma/client";
import { teacherCanAccessSection } from "../../auth/staffing.js";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { writeAudit } from "../audit/service.js";

export const TIMETABLE_WEEKDAYS: Weekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

const WEEKDAY_LABEL: Record<Weekday, string> = {
  MON: "Monday",
  TUE: "Tuesday",
  WED: "Wednesday",
  THU: "Thursday",
  FRI: "Friday",
  SAT: "Saturday",
  SUN: "Sunday",
};

const WEEKDAY_SET = new Set<string>(TIMETABLE_WEEKDAYS);

type Actor = { schoolId: string; userId: string; role: Role };

function parseWeekday(value: string): Weekday {
  if (!WEEKDAY_SET.has(value)) {
    throw new AppError(400, "Choose a weekday from Monday to Saturday", "invalid_weekday");
  }
  return value as Weekday;
}

function parseClockTime(value: string, message: string): string {
  const match = value.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (!match) {
    throw new AppError(400, message, "invalid_time");
  }
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function minutes(clock: string): number {
  const [h, m] = clock.split(":").map((part) => Number(part));
  return h * 60 + m;
}

function parsePeriodName(value: string) {
  const name = value.trim();
  if (name.length < 1 || name.length > 40) {
    throw new AppError(400, "Enter a valid period name", "validation_error");
  }
  return name;
}

function parsePeriodNumber(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 20) {
    throw new AppError(400, "Period number must be between 1 and 20", "validation_error");
  }
  return value;
}

function mapPeriod(row: {
  id: string;
  name: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    periodNumber: row.periodNumber,
    startTime: row.startTime,
    endTime: row.endTime,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return minutes(aStart) < minutes(bEnd) && minutes(bStart) < minutes(aEnd);
}

async function assertNoPeriodOverlap(
  schoolId: string,
  startTime: string,
  endTime: string,
  excludeId?: string,
) {
  const others = await prisma.periodDefinition.findMany({
    where: {
      schoolId,
      status: "ACTIVE",
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, startTime: true, endTime: true, name: true },
  });
  const clash = others.find((row) => timesOverlap(startTime, endTime, row.startTime, row.endTime));
  if (clash) {
    throw new AppError(409, "This period overlaps another active period", "conflict");
  }
}

export async function listPeriods(
  schoolId: string,
  query: { status?: "ACTIVE" | "INACTIVE" | "ALL" } = {},
) {
  const statusFilter = query.status && query.status !== "ALL" ? query.status : undefined;
  const rows = await prisma.periodDefinition.findMany({
    where: { schoolId, ...(statusFilter ? { status: statusFilter } : {}) },
    orderBy: { periodNumber: "asc" },
  });
  return rows.map(mapPeriod);
}

export async function getPeriod(schoolId: string, periodId: string) {
  const row = await prisma.periodDefinition.findFirst({ where: { id: periodId, schoolId } });
  if (!row) throw new AppError(404, "Period not found", "not_found");
  return mapPeriod(row);
}

export async function createPeriod(
  schoolId: string,
  actorUserId: string,
  input: { name: string; startTime: string; endTime: string; periodNumber?: number },
) {
  const name = parsePeriodName(input.name);
  const startTime = parseClockTime(input.startTime, "Enter a valid start time (HH:MM)");
  const endTime = parseClockTime(input.endTime, "Enter a valid end time (HH:MM)");
  if (minutes(startTime) >= minutes(endTime)) {
    throw new AppError(400, "Start time must be before end time", "invalid_time");
  }
  await assertNoPeriodOverlap(schoolId, startTime, endTime);

  let periodNumber = input.periodNumber;
  if (periodNumber === undefined) {
    const last = await prisma.periodDefinition.findFirst({
      where: { schoolId },
      orderBy: { periodNumber: "desc" },
      select: { periodNumber: true },
    });
    periodNumber = (last?.periodNumber ?? 0) + 1;
  }
  periodNumber = parsePeriodNumber(periodNumber);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.periodDefinition.create({
        data: { schoolId, name, startTime, endTime, periodNumber, status: "ACTIVE" },
      });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "period.created",
          entityType: "PeriodDefinition",
          entityId: row.id,
          metadata: { name, startTime, endTime, periodNumber },
        },
        { auditLog: tx.auditLog },
      );
      return row;
    });
    return mapPeriod(created);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A period with this number already exists", "conflict");
    }
    throw e;
  }
}

export async function updatePeriod(
  schoolId: string,
  actorUserId: string,
  periodId: string,
  input: { name?: string; startTime?: string; endTime?: string; periodNumber?: number },
) {
  const existing = await prisma.periodDefinition.findFirst({ where: { id: periodId, schoolId } });
  if (!existing) throw new AppError(404, "Period not found", "not_found");

  const data: {
    name?: string;
    startTime?: string;
    endTime?: string;
    periodNumber?: number;
  } = {};
  const changed: string[] = [];

  if (input.name !== undefined) {
    const name = parsePeriodName(input.name);
    if (name !== existing.name) {
      data.name = name;
      changed.push("name");
    }
  }
  if (input.startTime !== undefined) {
    const startTime = parseClockTime(input.startTime, "Enter a valid start time (HH:MM)");
    if (startTime !== existing.startTime) {
      data.startTime = startTime;
      changed.push("startTime");
    }
  }
  if (input.endTime !== undefined) {
    const endTime = parseClockTime(input.endTime, "Enter a valid end time (HH:MM)");
    if (endTime !== existing.endTime) {
      data.endTime = endTime;
      changed.push("endTime");
    }
  }
  if (input.periodNumber !== undefined) {
    const periodNumber = parsePeriodNumber(input.periodNumber);
    if (periodNumber !== existing.periodNumber) {
      data.periodNumber = periodNumber;
      changed.push("periodNumber");
    }
  }

  if (changed.length === 0) return mapPeriod(existing);

  const nextStart = data.startTime ?? existing.startTime;
  const nextEnd = data.endTime ?? existing.endTime;
  if (minutes(nextStart) >= minutes(nextEnd)) {
    throw new AppError(400, "Start time must be before end time", "invalid_time");
  }
  if (existing.status === "ACTIVE" || data.startTime || data.endTime) {
    await assertNoPeriodOverlap(schoolId, nextStart, nextEnd, existing.id);
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.periodDefinition.update({ where: { id: existing.id }, data });
      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "period.updated",
          entityType: "PeriodDefinition",
          entityId: row.id,
          metadata: { fields: changed },
        },
        { auditLog: tx.auditLog },
      );
      return row;
    });
    return mapPeriod(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "A period with this number already exists", "conflict");
    }
    throw e;
  }
}

export async function setPeriodStatus(
  schoolId: string,
  actorUserId: string,
  periodId: string,
  status: "ACTIVE" | "INACTIVE",
) {
  const existing = await prisma.periodDefinition.findFirst({ where: { id: periodId, schoolId } });
  if (!existing) throw new AppError(404, "Period not found", "not_found");
  if (existing.status === status) return mapPeriod(existing);

  if (status === "ACTIVE") {
    await assertNoPeriodOverlap(schoolId, existing.startTime, existing.endTime, existing.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.periodDefinition.update({
      where: { id: existing.id },
      data: { status },
    });
    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: status === "ACTIVE" ? "period.activated" : "period.deactivated",
        entityType: "PeriodDefinition",
        entityId: row.id,
        metadata: { name: existing.name, from: existing.status, to: status },
      },
      { auditLog: tx.auditLog },
    );
    return row;
  });
  return mapPeriod(updated);
}

function mapSlot(row: {
  id: string;
  weekday: Weekday;
  academicYear: { id: string; name: string; status: AcademicYearStatus };
  period: { id: string; name: string; periodNumber: number; startTime: string; endTime: string; status: UserStatus };
  subject: { id: string; name: string; code: string };
  teacher: { id: string; fullName: string; status: UserStatus };
  section: { id: string; name: string; class: { id: string; name: string } };
  teacherAssignmentId?: string | null;
  assignmentMissing?: boolean;
}) {
  return {
    id: row.id,
    weekday: row.weekday,
    weekdayLabel: WEEKDAY_LABEL[row.weekday],
    academicYear: {
      id: row.academicYear.id,
      name: row.academicYear.name,
      status: row.academicYear.status,
    },
    period: {
      id: row.period.id,
      name: row.period.name,
      periodNumber: row.period.periodNumber,
      startTime: row.period.startTime,
      endTime: row.period.endTime,
      status: row.period.status,
    },
    subject: { id: row.subject.id, name: row.subject.name, code: row.subject.code },
    teacher: { id: row.teacher.id, fullName: row.teacher.fullName, status: row.teacher.status },
    class: { id: row.section.class.id, name: row.section.class.name },
    section: { id: row.section.id, name: row.section.name },
    teacherAssignmentId: row.teacherAssignmentId ?? null,
    assignmentMissing: row.assignmentMissing ?? false,
  };
}

const slotInclude = {
  academicYear: { select: { id: true, name: true, status: true } },
  period: {
    select: { id: true, name: true, periodNumber: true, startTime: true, endTime: true, status: true },
  },
  subject: { select: { id: true, name: true, code: true } },
  teacher: { select: { id: true, fullName: true, status: true } },
  section: { select: { id: true, name: true, class: { select: { id: true, name: true } } } },
} as const;

async function attachAssignments<T extends { academicYear: { id: string }; teacher: { id: string }; subject: { id: string }; section: { id: string } }>(
  schoolId: string,
  slots: T[],
) {
  if (slots.length === 0) return [];
  const assignments = await prisma.teacherAssignment.findMany({
    where: { schoolId, academicYearId: { in: [...new Set(slots.map((s) => s.academicYear.id))] } },
    select: { id: true, academicYearId: true, teacherId: true, subjectId: true, sectionId: true },
  });
  const key = (a: { academicYearId: string; teacherId: string; subjectId: string; sectionId: string }) =>
    `${a.academicYearId}:${a.teacherId}:${a.subjectId}:${a.sectionId}`;
  const byKey = new Map(assignments.map((row) => [key(row), row.id]));
  return slots.map((slot) => {
    const teacherAssignmentId = byKey.get(
      `${slot.academicYear.id}:${slot.teacher.id}:${slot.subject.id}:${slot.section.id}`,
    ) ?? null;
    return { ...slot, teacherAssignmentId, assignmentMissing: !teacherAssignmentId };
  });
}

function groupByWeekday<T extends { weekday: Weekday; period: { periodNumber: number } }>(slots: T[]) {
  const order = [...TIMETABLE_WEEKDAYS, "SUN" as Weekday];
  return order
    .map((weekday) => ({
      weekday,
      label: WEEKDAY_LABEL[weekday],
      entries: slots
        .filter((slot) => slot.weekday === weekday)
        .sort((a, b) => a.period.periodNumber - b.period.periodNumber),
    }))
    .filter((day) => day.weekday !== "SUN" || day.entries.length > 0);
}

async function loadYear(schoolId: string, academicYearId: string, mode: "read" | "write") {
  const year = await prisma.academicYear.findFirst({ where: { id: academicYearId, schoolId } });
  if (!year) throw new AppError(400, "Academic year not found", "invalid_academic_year");
  if (mode === "write" && year.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }
  return year;
}

async function loadAssignment(schoolId: string, academicYearId: string, teacherAssignmentId: string) {
  const assignment = await prisma.teacherAssignment.findFirst({
    where: { id: teacherAssignmentId, schoolId },
    include: {
      teacher: { select: { id: true, status: true, deletedAt: true, fullName: true } },
      subject: { select: { id: true, status: true, name: true } },
      section: {
        select: {
          id: true,
          status: true,
          name: true,
          classId: true,
          class: { select: { id: true, name: true, status: true } },
        },
      },
    },
  });
  if (!assignment) {
    throw new AppError(400, "Teacher assignment not found", "invalid_assignment");
  }
  if (assignment.academicYearId !== academicYearId) {
    throw new AppError(400, "Assignment does not belong to this academic year", "invalid_assignment");
  }
  if (assignment.teacher.deletedAt || assignment.teacher.status !== "ACTIVE") {
    throw new AppError(400, "This teacher account is inactive", "inactive_teacher");
  }
  if (assignment.subject.status !== "ACTIVE") {
    throw new AppError(400, "This subject is not active", "invalid_subject");
  }
  if (assignment.section.status !== "ACTIVE" || assignment.section.class.status !== "ACTIVE") {
    throw new AppError(400, "This class or section is not active", "invalid_section");
  }
  return assignment;
}

async function loadActivePeriod(schoolId: string, periodId: string) {
  const period = await prisma.periodDefinition.findFirst({ where: { id: periodId, schoolId } });
  if (!period) throw new AppError(400, "Period not found", "invalid_period");
  if (period.status !== "ACTIVE") {
    throw new AppError(400, "This period is not active", "invalid_period");
  }
  return period;
}

async function assertNoConflicts(
  tx: Prisma.TransactionClient,
  input: {
    academicYearId: string;
    teacherId: string;
    sectionId: string;
    weekday: Weekday;
    periodId: string;
    excludeId?: string;
  },
) {
  const teacherClash = await tx.timetableSlot.findFirst({
    where: {
      academicYearId: input.academicYearId,
      teacherId: input.teacherId,
      weekday: input.weekday,
      periodId: input.periodId,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    },
    select: { id: true },
  });
  if (teacherClash) {
    throw new AppError(409, "This teacher already has a class at that time", "conflict");
  }
  const sectionClash = await tx.timetableSlot.findFirst({
    where: {
      academicYearId: input.academicYearId,
      sectionId: input.sectionId,
      weekday: input.weekday,
      periodId: input.periodId,
      ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
    },
    select: { id: true },
  });
  if (sectionClash) {
    throw new AppError(409, "This section already has a class at that time", "conflict");
  }
}

function conflictFromUnique(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new AppError(409, "This timetable slot is already taken", "conflict");
  }
  throw e;
}

export async function listSectionAssignments(
  schoolId: string,
  academicYearId: string,
  sectionId: string,
) {
  await loadYear(schoolId, academicYearId, "read");
  const section = await prisma.section.findFirst({
    where: { id: sectionId, schoolId },
    select: { id: true },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");

  const rows = await prisma.teacherAssignment.findMany({
    where: { schoolId, academicYearId, sectionId },
    include: {
      teacher: { select: { id: true, fullName: true, status: true, deletedAt: true } },
      subject: { select: { id: true, name: true, code: true, status: true } },
      section: { select: { id: true, name: true, class: { select: { id: true, name: true } } } },
      academicYear: { select: { id: true, name: true, status: true } },
    },
    orderBy: [{ subject: { name: "asc" } }, { teacher: { fullName: "asc" } }],
  });

  return rows
    .filter((row) => !row.teacher.deletedAt && row.teacher.status === "ACTIVE" && row.subject.status === "ACTIVE")
    .map((row) => ({
      id: row.id,
      teacher: { id: row.teacher.id, fullName: row.teacher.fullName },
      subject: { id: row.subject.id, name: row.subject.name, code: row.subject.code },
      class: row.section.class,
      section: { id: row.section.id, name: row.section.name },
      academicYear: row.academicYear,
    }));
}

export async function createTimetableSlot(
  actor: Actor,
  input: { academicYearId: string; teacherAssignmentId: string; periodId: string; weekday: string },
) {
  const weekday = parseWeekday(input.weekday);
  const year = await loadYear(actor.schoolId, input.academicYearId, "write");
  const assignment = await loadAssignment(actor.schoolId, year.id, input.teacherAssignmentId);
  await loadActivePeriod(actor.schoolId, input.periodId);

  try {
    const created = await prisma.$transaction(async (tx) => {
      await assertNoConflicts(tx, {
        academicYearId: year.id,
        teacherId: assignment.teacherId,
        sectionId: assignment.sectionId,
        weekday,
        periodId: input.periodId,
      });
      const slot = await tx.timetableSlot.create({
        data: {
          schoolId: actor.schoolId,
          academicYearId: year.id,
          sectionId: assignment.sectionId,
          weekday,
          periodId: input.periodId,
          subjectId: assignment.subjectId,
          teacherId: assignment.teacherId,
        },
        include: slotInclude,
      });
      await writeAudit(
        {
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          action: "timetable.created",
          entityType: "TimetableSlot",
          entityId: slot.id,
          metadata: {
            weekday,
            periodId: input.periodId,
            teacherAssignmentId: assignment.id,
            sectionId: assignment.sectionId,
          },
        },
        { auditLog: tx.auditLog },
      );
      return slot;
    });
    const [mapped] = await attachAssignments(actor.schoolId, [created]);
    return mapSlot(mapped);
  } catch (e) {
    if (e instanceof AppError) throw e;
    conflictFromUnique(e);
  }
}

export async function updateTimetableSlot(
  actor: Actor,
  slotId: string,
  input: { teacherAssignmentId?: string; periodId?: string; weekday?: string },
) {
  const existing = await prisma.timetableSlot.findFirst({
    where: { id: slotId, schoolId: actor.schoolId },
  });
  if (!existing) throw new AppError(404, "Timetable entry not found", "not_found");
  await loadYear(actor.schoolId, existing.academicYearId, "write");

  const weekday = input.weekday !== undefined ? parseWeekday(input.weekday) : existing.weekday;
  const periodId = input.periodId ?? existing.periodId;
  if (periodId !== existing.periodId) {
    await loadActivePeriod(actor.schoolId, periodId);
  }

  let teacherId = existing.teacherId;
  let subjectId = existing.subjectId;
  let sectionId = existing.sectionId;
  let assignmentId: string | undefined;

  if (input.teacherAssignmentId) {
    const assignment = await loadAssignment(actor.schoolId, existing.academicYearId, input.teacherAssignmentId);
    teacherId = assignment.teacherId;
    subjectId = assignment.subjectId;
    sectionId = assignment.sectionId;
    assignmentId = assignment.id;
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await assertNoConflicts(tx, {
        academicYearId: existing.academicYearId,
        teacherId,
        sectionId,
        weekday,
        periodId,
        excludeId: existing.id,
      });
      const slot = await tx.timetableSlot.update({
        where: { id: existing.id },
        data: { weekday, periodId, teacherId, subjectId, sectionId },
        include: slotInclude,
      });
      await writeAudit(
        {
          schoolId: actor.schoolId,
          actorUserId: actor.userId,
          action: "timetable.updated",
          entityType: "TimetableSlot",
          entityId: slot.id,
          metadata: {
            weekday,
            periodId,
            teacherAssignmentId: assignmentId ?? null,
          },
        },
        { auditLog: tx.auditLog },
      );
      return slot;
    });
    const [mapped] = await attachAssignments(actor.schoolId, [updated]);
    return mapSlot(mapped);
  } catch (e) {
    if (e instanceof AppError) throw e;
    conflictFromUnique(e);
  }
}

export async function deleteTimetableSlot(actor: Actor, slotId: string) {
  const existing = await prisma.timetableSlot.findFirst({
    where: { id: slotId, schoolId: actor.schoolId },
    include: { academicYear: { select: { status: true } } },
  });
  if (!existing) throw new AppError(404, "Timetable entry not found", "not_found");
  if (existing.academicYear.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }

  await prisma.$transaction(async (tx) => {
    await tx.timetableSlot.delete({ where: { id: existing.id } });
    await writeAudit(
      {
        schoolId: actor.schoolId,
        actorUserId: actor.userId,
        action: "timetable.deleted",
        entityType: "TimetableSlot",
        entityId: existing.id,
        metadata: {
          weekday: existing.weekday,
          periodId: existing.periodId,
          sectionId: existing.sectionId,
        },
      },
      { auditLog: tx.auditLog },
    );
  });
}

async function toView(
  schoolId: string,
  slots: Array<{
    id: string;
    weekday: Weekday;
    academicYear: { id: string; name: string; status: AcademicYearStatus };
    period: { id: string; name: string; periodNumber: number; startTime: string; endTime: string; status: UserStatus };
    subject: { id: string; name: string; code: string };
    teacher: { id: string; fullName: string; status: UserStatus };
    section: { id: string; name: string; class: { id: string; name: string } };
  }>,
  meta: {
    academicYear: { id: string; name: string; status: AcademicYearStatus } | null;
    section?: { id: string; name: string; class: { id: string; name: string } } | null;
    teacher?: { id: string; fullName: string } | null;
  },
) {
  const withAssignments = await attachAssignments(schoolId, slots);
  const mapped = withAssignments.map(mapSlot);
  return {
    academicYear: meta.academicYear
      ? { id: meta.academicYear.id, name: meta.academicYear.name, status: meta.academicYear.status }
      : null,
    section: meta.section
      ? { id: meta.section.id, name: meta.section.name, class: meta.section.class }
      : null,
    teacher: meta.teacher ?? null,
    days: groupByWeekday(mapped),
  };
}

export async function getSectionTimetable(
  actor: Actor,
  sectionId: string,
  academicYearId: string,
) {
  const year = await loadYear(actor.schoolId, academicYearId, "read");
  const section = await prisma.section.findFirst({
    where: { id: sectionId, schoolId: actor.schoolId },
    select: { id: true, name: true, class: { select: { id: true, name: true } } },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");

  if (actor.role === "TEACHER") {
    const ok = await teacherCanAccessSection(actor.schoolId, actor.userId, sectionId, year.id);
    if (!ok) throw new AppError(403, "Forbidden", "forbidden");
  }
  if (actor.role === "STUDENT") {
    const enrollment = await currentStudentEnrollment(actor.schoolId, actor.userId);
    if (!enrollment || enrollment.sectionId !== sectionId || enrollment.academicYearId !== year.id) {
      throw new AppError(403, "Forbidden", "forbidden");
    }
  }

  const slots = await prisma.timetableSlot.findMany({
    where: { schoolId: actor.schoolId, sectionId, academicYearId: year.id },
    include: slotInclude,
  });
  return toView(actor.schoolId, slots, { academicYear: year, section, teacher: null });
}

export async function getTeacherTimetable(actor: Actor, teacherId: string, academicYearId: string) {
  const year = await loadYear(actor.schoolId, academicYearId, "read");
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId: actor.schoolId, deletedAt: null },
    select: { id: true, fullName: true, userId: true },
  });
  if (!teacher) throw new AppError(404, "Teacher not found", "not_found");

  if (actor.role === "TEACHER" && teacher.userId !== actor.userId) {
    throw new AppError(403, "Forbidden", "forbidden");
  }
  if (actor.role === "STUDENT") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const slots = await prisma.timetableSlot.findMany({
    where: { schoolId: actor.schoolId, teacherId: teacher.id, academicYearId: year.id },
    include: slotInclude,
  });
  return toView(actor.schoolId, slots, {
    academicYear: year,
    section: null,
    teacher: { id: teacher.id, fullName: teacher.fullName },
  });
}

async function currentStudentEnrollment(schoolId: string, userId: string) {
  const student = await prisma.student.findFirst({
    where: { schoolId, userId, deletedAt: null },
    select: { id: true },
  });
  if (!student) return null;
  return prisma.enrollment.findFirst({
    where: { schoolId, studentId: student.id, status: "ACTIVE" },
    include: {
      academicYear: { select: { id: true, name: true, status: true } },
      section: { select: { id: true, name: true, class: { select: { id: true, name: true } } } },
    },
  });
}

export async function getMyTimetable(actor: Actor, academicYearId?: string) {
  if (actor.role === "STUDENT") {
    const enrollment = await currentStudentEnrollment(actor.schoolId, actor.userId);
    if (!enrollment) {
      return toView(actor.schoolId, [], { academicYear: null, section: null, teacher: null });
    }
    return getSectionTimetable(actor, enrollment.sectionId, enrollment.academicYearId);
  }

  if (actor.role === "TEACHER") {
    const teacher = await prisma.teacher.findFirst({
      where: { schoolId: actor.schoolId, userId: actor.userId, deletedAt: null },
      select: { id: true },
    });
    if (!teacher) throw new AppError(404, "Teacher not found", "not_found");
    let yearId = academicYearId;
    if (!yearId) {
      const active = await prisma.academicYear.findFirst({
        where: { schoolId: actor.schoolId, status: "ACTIVE" },
        select: { id: true },
      });
      if (!active) {
        return toView(actor.schoolId, [], { academicYear: null, section: null, teacher: null });
      }
      yearId = active.id;
    }
    return getTeacherTimetable(actor, teacher.id, yearId);
  }

  throw new AppError(400, "Select a section or teacher timetable", "validation_error");
}
