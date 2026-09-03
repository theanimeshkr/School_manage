import { EnrollmentStatus } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { addUtcDays, isoDateOnly, parseCalendarDate, utcDateOnly } from "../../lib/dates.js";
import { writeAudit } from "../audit/service.js";

export async function enroll(input: {
  schoolId: string;
  actorUserId: string;
  studentId: string;
  academicYearId: string;
  sectionId: string;
  startDate: string;
}) {
  const section = await prisma.section.findFirst({
    where: { id: input.sectionId, schoolId: input.schoolId },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");

  const active = await prisma.enrollment.findFirst({
    where: {
      studentId: input.studentId,
      schoolId: input.schoolId,
      status: EnrollmentStatus.ACTIVE,
    },
  });
  if (active) {
    throw new AppError(409, "Student already has an active enrollment", "conflict");
  }

  const enrollment = await prisma.enrollment.create({
    data: {
      schoolId: input.schoolId,
      studentId: input.studentId,
      academicYearId: input.academicYearId,
      classId: section.classId,
      sectionId: section.id,
      startDate: utcDateOnly(input.startDate),
      status: EnrollmentStatus.ACTIVE,
    },
    include: { student: true, class: true, section: true, academicYear: true },
  });

  await writeAudit({
    schoolId: input.schoolId,
    actorUserId: input.actorUserId,
    action: "enrollment.create",
    entityType: "Enrollment",
    entityId: enrollment.id,
  });
  return enrollment;
}

export async function transferStudent(input: {
  schoolId: string;
  actorUserId: string;
  studentId: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  effectiveDate: string;
}) {
  const student = await prisma.student.findFirst({
    where: { id: input.studentId, schoolId: input.schoolId, deletedAt: null },
    select: { id: true, userId: true, admissionNumber: true },
  });
  if (!student) {
    throw new AppError(404, "Student not found", "not_found");
  }

  const effective = parseCalendarDate(
    input.effectiveDate,
    "Effective date must be a valid date (YYYY-MM-DD)",
  );

  const year = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, schoolId: input.schoolId },
  });
  if (!year) {
    throw new AppError(400, "Academic year not found", "invalid_academic_year");
  }
  if (year.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }

  const klass = await prisma.class.findFirst({
    where: { id: input.classId, schoolId: input.schoolId },
  });
  if (!klass) {
    throw new AppError(400, "Class not found", "invalid_class");
  }
  if (klass.status !== "ACTIVE") {
    throw new AppError(400, "This class is not active", "invalid_class");
  }

  const section = await prisma.section.findFirst({
    where: { id: input.sectionId, schoolId: input.schoolId },
  });
  if (!section) {
    throw new AppError(400, "Section not found", "invalid_section");
  }
  if (section.classId !== input.classId) {
    throw new AppError(400, "Section does not belong to the selected class", "invalid_section");
  }
  if (section.status !== "ACTIVE") {
    throw new AppError(400, "This section is not active", "invalid_section");
  }

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.enrollment.findFirst({
      where: {
        studentId: student.id,
        schoolId: input.schoolId,
        status: EnrollmentStatus.ACTIVE,
      },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
      },
    });
    if (!current) {
      throw new AppError(409, "Student has no active enrollment", "conflict");
    }

    if (
      current.academicYearId === year.id &&
      current.classId === klass.id &&
      current.sectionId === section.id
    ) {
      throw new AppError(400, "Choose a different class or section", "same_placement");
    }

    if (isoDateOnly(effective) <= isoDateOnly(current.startDate)) {
      throw new AppError(
        400,
        "Effective date must be after the current enrollment start date",
        "invalid_date",
      );
    }

    const previousEndDate = addUtcDays(effective, -1);

    const previous = await tx.enrollment.update({
      where: { id: current.id },
      data: {
        status: EnrollmentStatus.TRANSFERRED,
        endDate: previousEndDate,
      },
    });

    const next = await tx.enrollment.create({
      data: {
        schoolId: input.schoolId,
        studentId: student.id,
        academicYearId: year.id,
        classId: klass.id,
        sectionId: section.id,
        startDate: effective,
        status: EnrollmentStatus.ACTIVE,
      },
    });

    const activeCount = await tx.enrollment.count({
      where: {
        studentId: student.id,
        schoolId: input.schoolId,
        status: EnrollmentStatus.ACTIVE,
      },
    });
    if (activeCount !== 1) {
      throw new AppError(409, "Student would not have exactly one active enrollment", "conflict");
    }

    await tx.auditLog.create({
      data: {
        schoolId: input.schoolId,
        actorUserId: input.actorUserId,
        action: "enrollment.transfer",
        entityType: "Student",
        entityId: student.id,
        metadata: {
          previousEnrollmentId: previous.id,
          newEnrollmentId: next.id,
          previousClassName: current.class.name,
          previousSectionName: current.section.name,
          newClassName: klass.name,
          newSectionName: section.name,
          effectiveDate: isoDateOnly(effective),
        },
      },
    });

    return { previous, next };
  });

  return {
    studentId: student.id,
    userId: student.userId,
    admissionNumber: student.admissionNumber,
    previousEnrollmentId: result.previous.id,
    newEnrollmentId: result.next.id,
  };
}

/** Legacy enrollment-id entry point; delegates to transferStudent. */
export async function transfer(input: {
  schoolId: string;
  actorUserId: string;
  enrollmentId: string;
  newSectionId: string;
  effectiveDate: string;
  academicYearId?: string;
  classId?: string;
}) {
  const current = await prisma.enrollment.findFirst({
    where: { id: input.enrollmentId, schoolId: input.schoolId, status: EnrollmentStatus.ACTIVE },
  });
  if (!current) throw new AppError(404, "Active enrollment not found", "not_found");
  const section = await prisma.section.findFirst({
    where: { id: input.newSectionId, schoolId: input.schoolId },
  });
  if (!section) throw new AppError(404, "Section not found", "not_found");

  return transferStudent({
    schoolId: input.schoolId,
    actorUserId: input.actorUserId,
    studentId: current.studentId,
    academicYearId: input.academicYearId ?? current.academicYearId,
    classId: input.classId ?? section.classId,
    sectionId: section.id,
    effectiveDate: input.effectiveDate,
  });
}

export async function listEnrollments(schoolId: string, academicYearId?: string) {
  return prisma.enrollment.findMany({
    where: { schoolId, ...(academicYearId ? { academicYearId } : {}) },
    include: { student: true, class: true, section: true },
    orderBy: { startDate: "desc" },
    take: 100,
  });
}

export async function myEnrollment(schoolId: string, userId: string) {
  const student = await prisma.student.findFirst({
    where: { schoolId, userId, status: "ACTIVE" },
  });
  if (!student) return null;
  return prisma.enrollment.findFirst({
    where: { studentId: student.id, status: "ACTIVE" },
    include: { class: true, section: true, academicYear: true },
  });
}
