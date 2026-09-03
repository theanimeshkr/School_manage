import { Prisma, Role, UserStatus } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { calendarDateInTimeZone, isoDateOnly, utcDateOnly } from "../../lib/dates.js";
import { normalizeMobile } from "../../lib/mobile.js";
import { writeAudit } from "../audit/service.js";
import { changeMobileNumber } from "../identity/service.js";

function parseOptionalGender(value: string | undefined): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (!GENDERS.has(value)) {
    throw new AppError(400, "Gender must be Female, Male, or Other", "validation_error");
  }
  return value;
}

export async function createStudent(input: {
  schoolId: string;
  actorUserId: string;
  fullName: string;
  admissionNumber: string;
  mobileNumber: string;
  academicYearId: string;
  classId: string;
  sectionId: string;
  startDate?: string;
  dateOfBirth?: string;
  gender?: string;
}) {
  const mobile = normalizeMobile(input.mobileNumber);
  const admissionNumber = input.admissionNumber.trim();
  const fullName = input.fullName.trim();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const school = await tx.school.findUnique({ where: { id: input.schoolId } });
      if (!school) throw new AppError(404, "School not found", "not_found");

      const year = await tx.academicYear.findFirst({
        where: { id: input.academicYearId, schoolId: input.schoolId },
      });
      if (!year) {
        throw new AppError(400, "Academic year not found", "invalid_academic_year");
      }
      if (year.status === "CLOSED") {
        throw new AppError(400, "This academic year is closed", "invalid_academic_year");
      }

      const klass = await tx.class.findFirst({
        where: { id: input.classId, schoolId: input.schoolId },
      });
      if (!klass) throw new AppError(400, "Class not found", "invalid_class");
      if (klass.status !== "ACTIVE") {
        throw new AppError(400, "This class is not active", "invalid_class");
      }

      const section = await tx.section.findFirst({
        where: { id: input.sectionId, schoolId: input.schoolId },
      });
      if (!section) throw new AppError(400, "Section not found", "invalid_section");
      if (section.classId !== input.classId) {
        throw new AppError(400, "Section does not belong to the selected class", "invalid_section");
      }
      if (section.status !== "ACTIVE") {
        throw new AppError(400, "This section is not active", "invalid_section");
      }

      const existingUser = await tx.user.findUnique({ where: { mobileNumber: mobile } });
      if (existingUser) {
        throw new AppError(409, "This mobile number is already assigned", "conflict");
      }

      const existingAdmission = await tx.student.findFirst({
        where: { schoolId: input.schoolId, admissionNumber },
      });
      if (existingAdmission) {
        throw new AppError(409, "This admission number is already in use", "conflict");
      }

      const startDate = utcDateOnly(
        input.startDate ?? calendarDateInTimeZone(school.timezone),
      );

      const user = await tx.user.create({
        data: {
          mobileNumber: mobile,
          mobileVerified: false,
          status: UserStatus.ACTIVE,
        },
      });

      await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId: input.schoolId,
          role: Role.STUDENT,
        },
      });

      const student = await tx.student.create({
        data: {
          schoolId: input.schoolId,
          userId: user.id,
          admissionNumber,
          fullName,
          dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,
          gender: input.gender,
        },
      });

      const enrollment = await tx.enrollment.create({
        data: {
          schoolId: input.schoolId,
          studentId: student.id,
          academicYearId: year.id,
          classId: klass.id,
          sectionId: section.id,
          startDate,
          status: "ACTIVE",
        },
      });

      return {
        id: student.id,
        userId: user.id,
        fullName: student.fullName,
        admissionNumber: student.admissionNumber,
        mobileNumber: user.mobileNumber,
        accountStatus: user.status,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender,
        profileImageUrl: null,
        createdAt: student.createdAt,
        currentEnrollment: {
          id: enrollment.id,
          status: enrollment.status,
          startDate: enrollment.startDate,
          endDate: enrollment.endDate,
          academicYearId: year.id,
          academicYearName: year.name,
          classId: klass.id,
          className: klass.name,
          sectionId: section.id,
          sectionName: section.name,
        },
      };
    });

    await writeAudit({
      schoolId: input.schoolId,
      actorUserId: input.actorUserId,
      action: "student.create",
      entityType: "Student",
      entityId: created.id,
    });

    return created;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "This student could not be created because a unique value is already in use", "conflict");
    }
    throw e;
  }
}

export async function listStudents(
  schoolId: string,
  query: {
    q?: string;
    classId?: string;
    sectionId?: string;
    status?: "ACTIVE" | "INACTIVE";
    cursor?: string;
    take?: number;
  } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 50);
  const search = query.q?.trim();
  const digits = search ? search.replace(/\D/g, "") : "";

  const searchOr =
    search && search.length > 0
      ? [
          { fullName: { contains: search, mode: "insensitive" as const } },
          { admissionNumber: { contains: search, mode: "insensitive" as const } },
          ...(digits.length >= 4
            ? [
                { user: { mobileNumber: { contains: digits } } },
                ...(digits.length === 10
                  ? [{ user: { mobileNumber: { contains: `+91${digits}` } } }]
                  : []),
              ]
            : []),
        ]
      : undefined;

  const rows = await prisma.student.findMany({
    where: {
      schoolId,
      deletedAt: null,
      ...(query.status ? { user: { status: query.status } } : {}),
      ...(query.classId || query.sectionId
        ? {
            enrollments: {
              some: {
                schoolId,
                status: "ACTIVE",
                ...(query.classId ? { classId: query.classId } : {}),
                ...(query.sectionId ? { sectionId: query.sectionId } : {}),
              },
            },
          }
        : {}),
      ...(searchOr ? { OR: searchOr } : {}),
    },
    include: {
      user: { select: { id: true, mobileNumber: true, status: true } },
      enrollments: {
        where: { status: "ACTIVE" },
        take: 1,
        include: {
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const students = page.map((s) => {
    const current = s.enrollments[0];
    return {
      id: s.id,
      userId: s.user.id,
      fullName: s.fullName,
      admissionNumber: s.admissionNumber,
      mobileNumber: s.user.mobileNumber,
      accountStatus: s.user.status,
      classId: current?.class.id ?? null,
      className: current?.class.name ?? null,
      sectionId: current?.section.id ?? null,
      sectionName: current?.section.name ?? null,
    };
  });

  return {
    students,
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getStudent(schoolId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId, deletedAt: null },
    include: {
      user: { select: { id: true, mobileNumber: true, status: true } },
      enrollments: {
        where: { status: "ACTIVE" },
        take: 1,
        include: {
          academicYear: { select: { id: true, name: true } },
          class: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!student) {
    throw new AppError(404, "Student not found", "not_found");
  }

  let profileImageUrl: string | null = null;
  if (student.profileFileId) {
    const file = await prisma.fileObject.findFirst({
      where: { id: student.profileFileId, schoolId },
      select: { url: true },
    });
    profileImageUrl = file?.url ?? null;
  }

  const current = student.enrollments[0];
  return {
    id: student.id,
    userId: student.user.id,
    fullName: student.fullName,
    admissionNumber: student.admissionNumber,
    mobileNumber: student.user.mobileNumber,
    accountStatus: student.user.status,
    dateOfBirth: student.dateOfBirth,
    gender: student.gender,
    profileImageUrl,
    createdAt: student.createdAt,
    currentEnrollment: current
      ? {
          id: current.id,
          status: current.status,
          startDate: current.startDate,
          endDate: current.endDate,
          academicYearId: current.academicYear.id,
          academicYearName: current.academicYear.name,
          classId: current.class.id,
          className: current.class.name,
          sectionId: current.section.id,
          sectionName: current.section.name,
        }
      : null,
  };
}

export async function listStudentEnrollments(schoolId: string, studentId: string) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId, deletedAt: null },
    select: { id: true, fullName: true },
  });
  if (!student) {
    throw new AppError(404, "Student not found", "not_found");
  }

  const rows = await prisma.enrollment.findMany({
    where: { studentId: student.id, schoolId },
    include: {
      academicYear: { select: { name: true, status: true } },
      class: { select: { name: true } },
      section: { select: { name: true } },
    },
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: 100,
  });

  return {
    student: { id: student.id, fullName: student.fullName },
    enrollments: rows.map((row) => ({
      academicYearName: row.academicYear.name,
      academicYearStatus: row.academicYear.status,
      className: row.class.name,
      sectionName: row.section.name,
      status: row.status,
      startDate: isoDateOnly(row.startDate),
      endDate: row.endDate ? isoDateOnly(row.endDate) : null,
      current: row.status === "ACTIVE",
    })),
  };
}

const GENDERS = new Set(["Female", "Male", "Other"]);

function parseOptionalDate(value: string): Date {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    throw new AppError(400, "Date of birth must be a valid date (YYYY-MM-DD)", "invalid_date");
  }
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, "Date of birth must be a valid date (YYYY-MM-DD)", "invalid_date");
  }
  if (date.getTime() > Date.now()) {
    throw new AppError(400, "Date of birth cannot be in the future", "invalid_date");
  }
  return date;
}

export async function updateStudent(
  schoolId: string,
  actorUserId: string,
  studentId: string,
  patch: {
    fullName?: string;
    dateOfBirth?: string | null;
    gender?: string | null;
  },
) {
  const existing = await prisma.student.findFirst({
    where: { id: studentId, schoolId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, "Student not found", "not_found");
  }

  const data: {
    fullName?: string;
    dateOfBirth?: Date | null;
    gender?: string | null;
  } = {};
  const changed: string[] = [];

  if (patch.fullName !== undefined) {
    const fullName = patch.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) {
      throw new AppError(400, "Name must be between 2 and 120 characters", "validation_error");
    }
    data.fullName = fullName;
    changed.push("fullName");
  }
  if (patch.dateOfBirth !== undefined) {
    data.dateOfBirth = patch.dateOfBirth === null || patch.dateOfBirth === ""
      ? null
      : parseOptionalDate(patch.dateOfBirth);
    changed.push("dateOfBirth");
  }
  if (patch.gender !== undefined) {
    if (patch.gender === null || patch.gender === "") {
      data.gender = null;
    } else if (!GENDERS.has(patch.gender)) {
      throw new AppError(400, "Gender must be Female, Male, or Other", "validation_error");
    } else {
      data.gender = patch.gender;
    }
    changed.push("gender");
  }

  if (changed.length === 0) {
    throw new AppError(400, "No editable fields were provided", "validation_error");
  }

  await prisma.student.update({
    where: { id: existing.id },
    data,
  });

  await writeAudit({
    schoolId,
    actorUserId,
    action: "student.update",
    entityType: "Student",
    entityId: existing.id,
    metadata: { fields: changed },
  });

  return getStudent(schoolId, studentId);
}

export async function changeStudentMobile(
  schoolId: string,
  actorUserId: string,
  studentId: string,
  newMobile: string,
) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId, deletedAt: null },
    select: { id: true, userId: true },
  });
  if (!student) {
    throw new AppError(404, "Student not found", "not_found");
  }

  await changeMobileNumber({
    schoolId,
    actorUserId,
    targetUserId: student.userId,
    newMobile,
    audit: {
      action: "student.mobile_number_changed",
      entityType: "Student",
      entityId: student.id,
      metadata: { fields: ["mobileNumber"] },
    },
  });

  return getStudent(schoolId, studentId);
}

export async function changeTeacherMobile(
  schoolId: string,
  actorUserId: string,
  teacherId: string,
  newMobile: string,
) {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    select: { id: true, userId: true },
  });
  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  await changeMobileNumber({
    schoolId,
    actorUserId,
    targetUserId: teacher.userId,
    newMobile,
    audit: {
      action: "teacher.mobile_number_changed",
      entityType: "Teacher",
      entityId: teacher.id,
      metadata: { fields: ["mobileNumber"] },
    },
  });

  return getTeacher(schoolId, teacherId);
}

export async function setTeacherAccountStatus(
  schoolId: string,
  actorUserId: string,
  teacherId: string,
  status: UserStatus,
) {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    select: {
      id: true,
      userId: true,
      user: { select: { status: true } },
    },
  });
  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  const previousStatus = teacher.user.status;
  if (previousStatus === status) {
    return getTeacher(schoolId, teacherId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: teacher.userId },
      data: { status },
    });
    if (status === UserStatus.INACTIVE) {
      await tx.refreshSession.updateMany({
        where: { userId: teacher.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await tx.auditLog.create({
      data: {
        schoolId,
        actorUserId,
        action:
          status === UserStatus.INACTIVE
            ? "teacher.account_deactivated"
            : "teacher.account_activated",
        entityType: "Teacher",
        entityId: teacher.id,
        metadata: { previousStatus, newStatus: status },
      },
    });
  });

  return getTeacher(schoolId, teacherId);
}

export async function setStudentAccountStatus(
  schoolId: string,
  actorUserId: string,
  studentId: string,
  status: UserStatus,
) {
  const student = await prisma.student.findFirst({
    where: { id: studentId, schoolId, deletedAt: null },
    select: {
      id: true,
      userId: true,
      user: { select: { status: true } },
    },
  });
  if (!student) {
    throw new AppError(404, "Student not found", "not_found");
  }

  const previousStatus = student.user.status;
  if (previousStatus === status) {
    return getStudent(schoolId, studentId);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: student.userId },
      data: { status },
    });
    if (status === UserStatus.INACTIVE) {
      await tx.refreshSession.updateMany({
        where: { userId: student.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await tx.auditLog.create({
      data: {
        schoolId,
        actorUserId,
        action:
          status === UserStatus.INACTIVE
            ? "student.account_deactivated"
            : "student.account_activated",
        entityType: "Student",
        entityId: student.id,
        metadata: { previousStatus, newStatus: status },
      },
    });
  });

  return getStudent(schoolId, studentId);
}

export async function createTeacher(input: {
  schoolId: string;
  actorUserId: string;
  fullName: string;
  mobileNumber: string;
  employeeNumber?: string;
  dateOfBirth?: string;
  gender?: string;
}) {
  const mobile = normalizeMobile(input.mobileNumber);
  const fullName = input.fullName.trim();
  if (fullName.length < 2 || fullName.length > 120) {
    throw new AppError(400, "Name must be between 2 and 120 characters", "validation_error");
  }
  const employeeNumber = input.employeeNumber?.trim() ? input.employeeNumber.trim() : undefined;
  const dateOfBirth = input.dateOfBirth ? parseOptionalDate(input.dateOfBirth) : undefined;
  const gender = parseOptionalGender(input.gender);
  const fields = [
    "fullName",
    "mobileNumber",
    ...(employeeNumber ? ["employeeNumber"] : []),
    ...(dateOfBirth ? ["dateOfBirth"] : []),
    ...(gender ? ["gender"] : []),
  ];

  try {
    const created = await prisma.$transaction(async (tx) => {
      const existingUser = await tx.user.findUnique({ where: { mobileNumber: mobile } });
      if (existingUser) {
        throw new AppError(409, "This mobile number is already assigned", "conflict");
      }

      if (employeeNumber) {
        const existingEmployee = await tx.teacher.findFirst({
          where: { schoolId: input.schoolId, employeeNumber },
        });
        if (existingEmployee) {
          throw new AppError(409, "This employee number is already in use", "conflict");
        }
      }

      const user = await tx.user.create({
        data: {
          mobileNumber: mobile,
          mobileVerified: false,
          status: UserStatus.ACTIVE,
        },
      });

      await tx.schoolMembership.create({
        data: {
          userId: user.id,
          schoolId: input.schoolId,
          role: Role.TEACHER,
        },
      });

      const teacher = await tx.teacher.create({
        data: {
          schoolId: input.schoolId,
          userId: user.id,
          fullName,
          employeeNumber,
          dateOfBirth,
          gender,
        },
      });

      await writeAudit(
        {
          schoolId: input.schoolId,
          actorUserId: input.actorUserId,
          action: "teacher.created",
          entityType: "Teacher",
          entityId: teacher.id,
          metadata: { fields },
        },
        tx,
      );

      return {
        id: teacher.id,
        userId: user.id,
        fullName: teacher.fullName,
        employeeNumber: teacher.employeeNumber ?? null,
        mobileNumber: user.mobileNumber,
        accountStatus: user.status,
        dateOfBirth: teacher.dateOfBirth ? isoDateOnly(teacher.dateOfBirth) : null,
        gender: teacher.gender ?? null,
        profileImageUrl: null,
        createdAt: teacher.createdAt,
        assignments: [],
      };
    });

    return created;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(
        409,
        "This teacher could not be created because a unique value is already in use",
        "conflict",
      );
    }
    throw e;
  }
}

export async function listTeachers(
  schoolId: string,
  query: {
    q?: string;
    status?: "ACTIVE" | "INACTIVE";
    cursor?: string;
    take?: number;
  } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 30);
  const search = query.q?.trim();
  const digits = search ? search.replace(/\D/g, "") : "";

  const searchOr =
    search && search.length > 0
      ? [
          { fullName: { contains: search, mode: "insensitive" as const } },
          { employeeNumber: { contains: search, mode: "insensitive" as const } },
          ...(digits.length >= 4
            ? [
                { user: { mobileNumber: { contains: digits } } },
                ...(digits.length === 10
                  ? [{ user: { mobileNumber: { contains: `+91${digits}` } } }]
                  : []),
              ]
            : []),
        ]
      : undefined;

  const rows = await prisma.teacher.findMany({
    where: {
      schoolId,
      deletedAt: null,
      ...(query.status ? { user: { status: query.status } } : {}),
      ...(searchOr ? { OR: searchOr } : {}),
    },
    include: {
      user: { select: { id: true, mobileNumber: true, status: true } },
      _count: { select: { assignments: true } },
    },
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  const teachers = page.map((t) => ({
    id: t.id,
    userId: t.user.id,
    fullName: t.fullName,
    employeeNumber: t.employeeNumber,
    mobileNumber: t.user.mobileNumber,
    accountStatus: t.user.status,
    assignmentCount: t._count.assignments,
  }));

  return {
    teachers,
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function updateTeacher(
  schoolId: string,
  actorUserId: string,
  teacherId: string,
  patch: {
    fullName?: string;
    employeeNumber?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
  },
) {
  const existing = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    select: {
      id: true,
      fullName: true,
      employeeNumber: true,
      dateOfBirth: true,
      gender: true,
    },
  });
  if (!existing) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  const data: {
    fullName?: string;
    employeeNumber?: string | null;
    dateOfBirth?: Date | null;
    gender?: string | null;
  } = {};
  const changed: string[] = [];

  if (patch.fullName !== undefined) {
    const fullName = patch.fullName.trim();
    if (fullName.length < 2 || fullName.length > 120) {
      throw new AppError(400, "Name must be between 2 and 120 characters", "validation_error");
    }
    if (fullName !== existing.fullName) {
      data.fullName = fullName;
      changed.push("fullName");
    }
  }

  if (patch.employeeNumber !== undefined) {
    const employeeNumber =
      patch.employeeNumber === null || patch.employeeNumber.trim() === ""
        ? null
        : patch.employeeNumber.trim();
    if (employeeNumber && employeeNumber.length > 40) {
      throw new AppError(400, "Employee number must be 40 characters or fewer", "validation_error");
    }
    const currentEmployee = existing.employeeNumber ?? null;
    if (employeeNumber !== currentEmployee) {
      if (employeeNumber) {
        const duplicate = await prisma.teacher.findFirst({
          where: {
            schoolId,
            employeeNumber,
            NOT: { id: existing.id },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(409, "This employee number is already in use", "conflict");
        }
      }
      data.employeeNumber = employeeNumber;
      changed.push("employeeNumber");
    }
  }

  if (patch.dateOfBirth !== undefined) {
    const dateOfBirth =
      patch.dateOfBirth === null || patch.dateOfBirth === ""
        ? null
        : parseOptionalDate(patch.dateOfBirth);
    const currentDob = existing.dateOfBirth ? isoDateOnly(existing.dateOfBirth) : null;
    const nextDob = dateOfBirth ? isoDateOnly(dateOfBirth) : null;
    if (nextDob !== currentDob) {
      data.dateOfBirth = dateOfBirth;
      changed.push("dateOfBirth");
    }
  }
  if (patch.gender !== undefined) {
    const gender =
      patch.gender === null || patch.gender === "" ? null : parseOptionalGender(patch.gender) ?? null;
    if (gender !== (existing.gender ?? null)) {
      data.gender = gender;
      changed.push("gender");
    }
  }

  if (changed.length === 0) {
    return getTeacher(schoolId, teacherId);
  }

  try {
    await prisma.teacher.update({
      where: { id: existing.id },
      data,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(409, "This employee number is already in use", "conflict");
    }
    throw e;
  }

  await writeAudit({
    schoolId,
    actorUserId,
    action: "teacher.updated",
    entityType: "Teacher",
    entityId: existing.id,
    metadata: { fields: changed },
  });

  return getTeacher(schoolId, teacherId);
}

export async function getTeacher(schoolId: string, teacherId: string) {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    include: {
      user: { select: { id: true, mobileNumber: true, status: true } },
      assignments: {
        include: {
          academicYear: { select: { id: true, name: true, status: true } },
          subject: { select: { id: true, name: true, code: true } },
          section: {
            select: {
              id: true,
              name: true,
              class: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: [{ createdAt: "asc" }],
      },
    },
  });
  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  let profileImageUrl: string | null = null;
  if (teacher.profileFileId) {
    const file = await prisma.fileObject.findFirst({
      where: { id: teacher.profileFileId, schoolId },
      select: { url: true },
    });
    profileImageUrl = file?.url ?? null;
  }

  return {
    id: teacher.id,
    userId: teacher.user.id,
    fullName: teacher.fullName,
    employeeNumber: teacher.employeeNumber,
    mobileNumber: teacher.user.mobileNumber,
    accountStatus: teacher.user.status,
    dateOfBirth: teacher.dateOfBirth ? isoDateOnly(teacher.dateOfBirth) : null,
    gender: teacher.gender,
    profileImageUrl,
    createdAt: teacher.createdAt,
    assignments: sortTeacherAssignments(teacher.assignments.map(mapTeacherAssignment)),
  };
}

function mapTeacherAssignment(row: {
  id: string;
  academicYear: { id: string; name: string; status: string };
  subject: { id: string; name: string; code: string };
  section: { id: string; name: string; class: { id: string; name: string } };
}) {
  return {
    id: row.id,
    academicYear: {
      id: row.academicYear.id,
      name: row.academicYear.name,
      status: row.academicYear.status,
    },
    subject: {
      id: row.subject.id,
      name: row.subject.name,
      code: row.subject.code,
    },
    class: {
      id: row.section.class.id,
      name: row.section.class.name,
    },
    section: {
      id: row.section.id,
      name: row.section.name,
    },
  };
}

const YEAR_STATUS_RANK: Record<string, number> = {
  ACTIVE: 0,
  PLANNING: 1,
  CLOSED: 2,
};

function sortTeacherAssignments<
  T extends {
    academicYear: { name: string; status: string };
    class: { name: string };
    section: { name: string };
    subject: { name: string };
  },
>(rows: T[]) {
  return [...rows].sort((a, b) => {
    const status =
      (YEAR_STATUS_RANK[a.academicYear.status] ?? 9) -
      (YEAR_STATUS_RANK[b.academicYear.status] ?? 9);
    if (status !== 0) return status;
    const year = a.academicYear.name.localeCompare(b.academicYear.name);
    if (year !== 0) return year;
    const klass = a.class.name.localeCompare(b.class.name);
    if (klass !== 0) return klass;
    const section = a.section.name.localeCompare(b.section.name);
    if (section !== 0) return section;
    return a.subject.name.localeCompare(b.subject.name);
  });
}

export async function listTeacherAssignments(schoolId: string, teacherId: string) {
  const teacher = await getTeacher(schoolId, teacherId);
  return { assignments: teacher.assignments };
}

export async function addTeacherAssignment(
  schoolId: string,
  actorUserId: string,
  teacherId: string,
  input: {
    academicYearId: string;
    classId: string;
    sectionId: string;
    subjectId: string;
  },
) {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    select: { id: true, userId: true, user: { select: { status: true } } },
  });
  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }
  const membership = await prisma.schoolMembership.findFirst({
    where: {
      userId: teacher.userId,
      schoolId,
      role: Role.TEACHER,
    },
    select: { id: true },
  });
  if (!membership) {
    throw new AppError(400, "This person is not a teacher at this school", "invalid_teacher");
  }
  if (teacher.user.status !== UserStatus.ACTIVE) {
    throw new AppError(400, "This teacher account is inactive", "inactive_teacher");
  }

  const year = await prisma.academicYear.findFirst({
    where: { id: input.academicYearId, schoolId },
  });
  if (!year) {
    throw new AppError(400, "Academic year not found", "invalid_academic_year");
  }
  if (year.status === "CLOSED") {
    throw new AppError(400, "This academic year is closed", "invalid_academic_year");
  }

  const klass = await prisma.class.findFirst({
    where: { id: input.classId, schoolId },
  });
  if (!klass) {
    throw new AppError(400, "Class not found", "invalid_class");
  }
  if (klass.status !== "ACTIVE") {
    throw new AppError(400, "This class is not active", "invalid_class");
  }

  const section = await prisma.section.findFirst({
    where: { id: input.sectionId, schoolId },
  });
  if (!section) {
    throw new AppError(400, "Section not found", "invalid_section");
  }
  if (section.classId !== klass.id) {
    throw new AppError(400, "Section does not belong to the selected class", "invalid_section");
  }
  if (section.status !== "ACTIVE") {
    throw new AppError(400, "This section is not active", "invalid_section");
  }

  const subject = await prisma.subject.findFirst({
    where: { id: input.subjectId, schoolId },
  });
  if (!subject) {
    throw new AppError(400, "Subject not found", "invalid_subject");
  }
  if (subject.status !== "ACTIVE") {
    throw new AppError(400, "This subject is not active", "invalid_subject");
  }

  const duplicate = await prisma.teacherAssignment.findUnique({
    where: {
      teacherId_academicYearId_sectionId_subjectId: {
        teacherId: teacher.id,
        academicYearId: year.id,
        sectionId: section.id,
        subjectId: subject.id,
      },
    },
  });
  if (duplicate) {
    throw new AppError(
      409,
      "Teacher is already assigned to this subject and class/section.",
      "conflict",
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.teacherAssignment.create({
        data: {
          schoolId,
          teacherId: teacher.id,
          academicYearId: year.id,
          sectionId: section.id,
          subjectId: subject.id,
        },
      });

      await writeAudit(
        {
          schoolId,
          actorUserId,
          action: "teacher.assignment.created",
          entityType: "TeacherAssignment",
          entityId: created.id,
          metadata: {
            teacherId: teacher.id,
            academicYearId: year.id,
            subjectId: subject.id,
            classId: klass.id,
            sectionId: section.id,
          },
        },
        tx,
      );
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new AppError(
        409,
        "Teacher is already assigned to this subject and class/section.",
        "conflict",
      );
    }
    throw e;
  }

  return getTeacher(schoolId, teacherId);
}

export async function removeTeacherAssignment(
  schoolId: string,
  actorUserId: string,
  teacherId: string,
  assignmentId: string,
) {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, schoolId, deletedAt: null },
    select: { id: true },
  });
  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  const assignment = await prisma.teacherAssignment.findFirst({
    where: { id: assignmentId, teacherId: teacher.id, schoolId },
    include: {
      academicYear: { select: { id: true, status: true } },
      subject: { select: { id: true } },
      section: { select: { id: true, classId: true } },
    },
  });
  if (!assignment) {
    throw new AppError(404, "Assignment not found", "not_found");
  }
  if (assignment.academicYear.status === "CLOSED") {
    throw new AppError(
      400,
      "Assignments for a closed academic year cannot be removed",
      "historical_assignment",
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacherAssignment.delete({ where: { id: assignment.id } });
    await writeAudit(
      {
        schoolId,
        actorUserId,
        action: "teacher.assignment.removed",
        entityType: "TeacherAssignment",
        entityId: assignment.id,
        metadata: {
          teacherId: teacher.id,
          academicYearId: assignment.academicYear.id,
          subjectId: assignment.subject.id,
          classId: assignment.section.classId,
          sectionId: assignment.section.id,
        },
      },
      tx,
    );
  });

  return getTeacher(schoolId, teacherId);
}
