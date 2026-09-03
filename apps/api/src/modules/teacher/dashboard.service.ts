import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";

export async function getTeacherDashboard(schoolId: string, userId: string) {
  const [teacher, academicYear] = await Promise.all([
    prisma.teacher.findFirst({
      where: { userId, schoolId, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        user: { select: { status: true } },
      },
    }),
    prisma.academicYear.findFirst({
      where: { schoolId, status: "ACTIVE" },
      select: { id: true, name: true, status: true },
    }),
  ]);

  if (!teacher) {
    throw new AppError(404, "Teacher not found", "not_found");
  }

  const rows = academicYear
    ? await prisma.teacherAssignment.findMany({
        where: {
          schoolId,
          teacherId: teacher.id,
          academicYearId: academicYear.id,
        },
        select: {
          subjectId: true,
          sectionId: true,
          subject: { select: { name: true } },
          section: {
            select: {
              name: true,
              class: { select: { name: true } },
            },
          },
        },
      })
    : [];

  const assignments = [...rows]
    .sort((a, b) => {
      const subject = a.subject.name.localeCompare(b.subject.name);
      if (subject !== 0) return subject;
      const klass = a.section.class.name.localeCompare(b.section.class.name);
      if (klass !== 0) return klass;
      return a.section.name.localeCompare(b.section.name);
    })
    .map((row) => ({
      subject: { name: row.subject.name },
      class: { name: row.section.class.name },
      section: { name: row.section.name },
    }));

  const subjects = new Set(rows.map((row) => row.subjectId)).size;
  const sections = new Set(rows.map((row) => row.sectionId)).size;

  return {
    teacher: {
      fullName: teacher.fullName,
      status: teacher.user.status,
    },
    academicYear: academicYear
      ? { name: academicYear.name, status: academicYear.status }
      : null,
    assignments,
    summary: {
      subjects,
      sections,
    },
  };
}
