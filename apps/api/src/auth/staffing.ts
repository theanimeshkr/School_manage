import { prisma } from "../db.js";

export async function teacherCanAccessSection(
  schoolId: string,
  teacherUserId: string,
  sectionId: string,
  academicYearId: string,
): Promise<boolean> {
  const teacher = await prisma.teacher.findFirst({
    where: { schoolId, userId: teacherUserId, status: "ACTIVE", deletedAt: null },
  });
  if (!teacher) return false;
  const [assigned, classTeacher] = await Promise.all([
    prisma.teacherAssignment.findFirst({
      where: { schoolId, teacherId: teacher.id, sectionId, academicYearId },
    }),
    prisma.sectionClassTeacher.findFirst({
      where: { schoolId, teacherId: teacher.id, sectionId, academicYearId },
    }),
  ]);
  return Boolean(assigned || classTeacher);
}

export async function isClassTeacher(
  schoolId: string,
  teacherUserId: string,
  sectionId: string,
  academicYearId: string,
): Promise<boolean> {
  const teacher = await prisma.teacher.findFirst({
    where: { schoolId, userId: teacherUserId, status: "ACTIVE", deletedAt: null },
  });
  if (!teacher) return false;
  const row = await prisma.sectionClassTeacher.findFirst({
    where: { schoolId, teacherId: teacher.id, sectionId, academicYearId },
  });
  return Boolean(row);
}
