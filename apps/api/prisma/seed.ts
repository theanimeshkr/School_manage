import "dotenv/config";
import {
  AcademicYearStatus,
  AttendanceStatus,
  Role,
  UserStatus,
  Weekday,
} from "@prisma/client";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

async function main() {
  const schoolCode = (process.env.SEED_SCHOOL_CODE ?? "demo").toLowerCase();
  const schoolName = process.env.SEED_SCHOOL_NAME ?? "Demo School";
  const timezone = process.env.SCHOOL_TIMEZONE ?? "Asia/Kolkata";
  const adminMobile = process.env.SEED_ADMIN_MOBILE ?? "+919999999999";
  const adminName = process.env.SEED_ADMIN_NAME ?? "Principal";
  const teacherMobile = process.env.SEED_TEACHER_MOBILE ?? "+919999999997";
  const studentMobile = process.env.SEED_STUDENT_MOBILE ?? "+919999999998";

  const school = await prisma.school.upsert({
    where: { code: schoolCode },
    update: { name: schoolName, timezone },
    create: { code: schoolCode, name: schoolName, timezone },
  });

  const adminUser = await prisma.user.upsert({
    where: { mobileNumber: adminMobile },
    update: { status: UserStatus.ACTIVE },
    create: {
      mobileNumber: adminMobile,
      mobileVerified: false,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.schoolMembership.upsert({
    where: {
      userId_schoolId_role: {
        userId: adminUser.id,
        schoolId: school.id,
        role: Role.ADMIN,
      },
    },
    update: { status: "ACTIVE" },
    create: {
      userId: adminUser.id,
      schoolId: school.id,
      role: Role.ADMIN,
    },
  });

  const year = await prisma.academicYear.upsert({
    where: { schoolId_name: { schoolId: school.id, name: "2026-27" } },
    update: {},
    create: {
      schoolId: school.id,
      name: "2026-27",
      startDate: utcDate("2026-04-01"),
      endDate: utcDate("2027-03-31"),
      status: AcademicYearStatus.ACTIVE,
    },
  });

  const klass = await prisma.class.upsert({
    where: { schoolId_name: { schoolId: school.id, name: "Grade 10" } },
    update: {},
    create: { schoolId: school.id, name: "Grade 10", sortOrder: 10 },
  });

  const section = await prisma.section.upsert({
    where: { classId_name: { classId: klass.id, name: "A" } },
    update: {},
    create: { schoolId: school.id, classId: klass.id, name: "A" },
  });

  const subject = await prisma.subject.upsert({
    where: { schoolId_code: { schoolId: school.id, code: "MAT" } },
    update: {},
    create: { schoolId: school.id, code: "MAT", name: "Mathematics" },
  });

  const existingScheme = await prisma.gradingScheme.findFirst({
    where: { schoolId: school.id, name: "Letter A-F" },
  });
  if (!existingScheme) {
    await prisma.gradingScheme.create({
      data: {
        schoolId: school.id,
        academicYearId: year.id,
        name: "Letter A-F",
        bands: {
          create: [
            { label: "A", minScore: 80, maxScore: 100, sortOrder: 1 },
            { label: "B", minScore: 60, maxScore: 79.99, sortOrder: 2 },
            { label: "C", minScore: 40, maxScore: 59.99, sortOrder: 3 },
            { label: "F", minScore: 0, maxScore: 39.99, sortOrder: 4 },
          ],
        },
      },
    });
  }

  const period1 = await prisma.periodDefinition.upsert({
    where: { schoolId_periodNumber: { schoolId: school.id, periodNumber: 1 } },
    update: { name: "Period 1", startTime: "09:00", endTime: "09:45", status: "ACTIVE" },
    create: {
      schoolId: school.id,
      periodNumber: 1,
      name: "Period 1",
      startTime: "09:00",
      endTime: "09:45",
    },
  });

  const period2 = await prisma.periodDefinition.upsert({
    where: { schoolId_periodNumber: { schoolId: school.id, periodNumber: 2 } },
    update: { name: "Period 2", startTime: "09:50", endTime: "10:35", status: "ACTIVE" },
    create: {
      schoolId: school.id,
      periodNumber: 2,
      name: "Period 2",
      startTime: "09:50",
      endTime: "10:35",
    },
  });

  // --- Demo teacher ---
  const teacherUser = await prisma.user.upsert({
    where: { mobileNumber: teacherMobile },
    update: { status: UserStatus.ACTIVE },
    create: {
      mobileNumber: teacherMobile,
      mobileVerified: false,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.schoolMembership.upsert({
    where: {
      userId_schoolId_role: {
        userId: teacherUser.id,
        schoolId: school.id,
        role: Role.TEACHER,
      },
    },
    update: { status: "ACTIVE" },
    create: {
      userId: teacherUser.id,
      schoolId: school.id,
      role: Role.TEACHER,
    },
  });

  let teacher = await prisma.teacher.findFirst({
    where: { schoolId: school.id, userId: teacherUser.id, deletedAt: null },
  });
  if (!teacher) {
    teacher = await prisma.teacher.create({
      data: {
        schoolId: school.id,
        userId: teacherUser.id,
        fullName: "Demo Teacher",
        employeeNumber: "DEMO-TCH-001",
        status: UserStatus.ACTIVE,
      },
    });
  } else {
    teacher = await prisma.teacher.update({
      where: { id: teacher.id },
      data: {
        fullName: "Demo Teacher",
        employeeNumber: "DEMO-TCH-001",
        status: UserStatus.ACTIVE,
        deletedAt: null,
      },
    });
  }

  await prisma.teacherAssignment.upsert({
    where: {
      teacherId_academicYearId_sectionId_subjectId: {
        teacherId: teacher.id,
        academicYearId: year.id,
        sectionId: section.id,
        subjectId: subject.id,
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      teacherId: teacher.id,
      academicYearId: year.id,
      sectionId: section.id,
      subjectId: subject.id,
    },
  });

  const classTeacher = await prisma.sectionClassTeacher.findUnique({
    where: {
      academicYearId_sectionId: {
        academicYearId: year.id,
        sectionId: section.id,
      },
    },
  });
  if (!classTeacher) {
    await prisma.sectionClassTeacher.create({
      data: {
        schoolId: school.id,
        academicYearId: year.id,
        sectionId: section.id,
        teacherId: teacher.id,
      },
    });
  } else if (classTeacher.teacherId !== teacher.id) {
    await prisma.sectionClassTeacher.update({
      where: { id: classTeacher.id },
      data: { teacherId: teacher.id },
    });
  }

  // --- Demo student ---
  const studentUser = await prisma.user.upsert({
    where: { mobileNumber: studentMobile },
    update: { status: UserStatus.ACTIVE },
    create: {
      mobileNumber: studentMobile,
      mobileVerified: false,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.schoolMembership.upsert({
    where: {
      userId_schoolId_role: {
        userId: studentUser.id,
        schoolId: school.id,
        role: Role.STUDENT,
      },
    },
    update: { status: "ACTIVE" },
    create: {
      userId: studentUser.id,
      schoolId: school.id,
      role: Role.STUDENT,
    },
  });

  let student = await prisma.student.findFirst({
    where: { schoolId: school.id, userId: studentUser.id, deletedAt: null },
  });
  if (!student) {
    student = await prisma.student.create({
      data: {
        schoolId: school.id,
        userId: studentUser.id,
        fullName: "Demo Student",
        admissionNumber: "DEMO-STU-001",
        status: UserStatus.ACTIVE,
      },
    });
  } else {
    student = await prisma.student.update({
      where: { id: student.id },
      data: {
        fullName: "Demo Student",
        admissionNumber: "DEMO-STU-001",
        status: UserStatus.ACTIVE,
        deletedAt: null,
      },
    });
  }

  let enrollment = await prisma.enrollment.findFirst({
    where: {
      schoolId: school.id,
      studentId: student.id,
      academicYearId: year.id,
      status: "ACTIVE",
    },
  });
  if (!enrollment) {
    enrollment = await prisma.enrollment.create({
      data: {
        schoolId: school.id,
        studentId: student.id,
        academicYearId: year.id,
        classId: klass.id,
        sectionId: section.id,
        startDate: utcDate("2026-04-01"),
        status: "ACTIVE",
      },
    });
  } else {
    enrollment = await prisma.enrollment.update({
      where: { id: enrollment.id },
      data: {
        classId: klass.id,
        sectionId: section.id,
        endDate: null,
        status: "ACTIVE",
      },
    });
  }

  // Deterministic daily attendance for student smoke tests
  const attendanceSeed: Array<{ date: string; status: AttendanceStatus }> = [
    { date: "2026-08-04", status: "PRESENT" },
    { date: "2026-08-05", status: "PRESENT" },
    { date: "2026-08-06", status: "ABSENT" },
    { date: "2026-08-07", status: "LATE" },
    { date: "2026-08-08", status: "EXCUSED" },
  ];

  for (const row of attendanceSeed) {
    const onDate = utcDate(row.date);
    const existing = await prisma.attendanceRecord.findFirst({
      where: {
        enrollmentId: enrollment.id,
        onDate,
        periodId: null,
      },
    });
    if (existing) {
      if (existing.status !== row.status) {
        await prisma.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            status: row.status,
            classNameSnap: klass.name,
            sectionNameSnap: section.name,
            markedByUserId: teacherUser.id,
          },
        });
      }
      continue;
    }
    const created = await prisma.attendanceRecord.create({
      data: {
        schoolId: school.id,
        academicYearId: year.id,
        enrollmentId: enrollment.id,
        onDate,
        status: row.status,
        classNameSnap: klass.name,
        sectionNameSnap: section.name,
        markedByUserId: teacherUser.id,
      },
    });
    await prisma.attendanceRevision.create({
      data: {
        recordId: created.id,
        fromStatus: null,
        toStatus: row.status,
        actorUserId: teacherUser.id,
        reason: "Demo seed",
      },
    });
  }

  // Timetable: Mon P1 + Tue P2 for demo section/teacher
  for (const slot of [
    { weekday: Weekday.MON, periodId: period1.id },
    { weekday: Weekday.TUE, periodId: period2.id },
  ] as const) {
    const existingSlot = await prisma.timetableSlot.findUnique({
      where: {
        academicYearId_sectionId_weekday_periodId: {
          academicYearId: year.id,
          sectionId: section.id,
          weekday: slot.weekday,
          periodId: slot.periodId,
        },
      },
    });
    if (!existingSlot) {
      await prisma.timetableSlot.create({
        data: {
          schoolId: school.id,
          academicYearId: year.id,
          sectionId: section.id,
          weekday: slot.weekday,
          periodId: slot.periodId,
          subjectId: subject.id,
          teacherId: teacher.id,
        },
      });
    } else {
      await prisma.timetableSlot.update({
        where: { id: existingSlot.id },
        data: {
          subjectId: subject.id,
          teacherId: teacher.id,
        },
      });
    }
  }

  console.log("Seeded school", school.code);
  console.log("  ADMIN   ", adminMobile, `(${adminName})`);
  console.log("  TEACHER ", teacherMobile, "(Demo Teacher)");
  console.log("  STUDENT ", studentMobile, "(Demo Student)");
  console.log("  Year    ", year.name, "• Class", klass.name, "• Section", section.name);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
