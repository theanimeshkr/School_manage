import "dotenv/config";
import { AcademicYearStatus, Role, UserStatus } from "@prisma/client";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const schoolCode = (process.env.SEED_SCHOOL_CODE ?? "demo").toLowerCase();
  const schoolName = process.env.SEED_SCHOOL_NAME ?? "Demo School";
  const timezone = process.env.SCHOOL_TIMEZONE ?? "Asia/Kolkata";
  const adminMobile = process.env.SEED_ADMIN_MOBILE ?? "+919999999999";
  const adminName = process.env.SEED_ADMIN_NAME ?? "Principal";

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
      startDate: new Date("2026-04-01"),
      endDate: new Date("2027-03-31"),
      status: AcademicYearStatus.ACTIVE,
    },
  });

  const klass = await prisma.class.upsert({
    where: { schoolId_name: { schoolId: school.id, name: "Grade 10" } },
    update: {},
    create: { schoolId: school.id, name: "Grade 10", sortOrder: 10 },
  });

  await prisma.section.upsert({
    where: { classId_name: { classId: klass.id, name: "A" } },
    update: {},
    create: { schoolId: school.id, classId: klass.id, name: "A" },
  });

  await prisma.subject.upsert({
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

  console.log("Seeded school", school.code, "admin mobile", adminMobile);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
