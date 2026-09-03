import { prisma } from "../../db.js";
import { calendarDateInTimeZone, utcDateOnly } from "../../lib/dates.js";

const EMPTY_STATUS = {
  PRESENT: 0,
  ABSENT: 0,
  LATE: 0,
  EXCUSED: 0,
  HOLIDAY: 0,
};

export async function getAdminDashboard(schoolId: string) {
  const school = await prisma.school.findUniqueOrThrow({
    where: { id: schoolId },
    select: { id: true, name: true, code: true, timezone: true },
  });

  const today = calendarDateInTimeZone(school.timezone);
  const onDate = utcDateOnly(today);

  const [
    totalStudents,
    totalTeachers,
    activeClasses,
    expectedToday,
    attendanceGroups,
    pendingLeaveCount,
    recentNotices,
  ] = await Promise.all([
    prisma.student.count({ where: { schoolId, deletedAt: null } }),
    prisma.teacher.count({ where: { schoolId, deletedAt: null } }),
    prisma.class.count({ where: { schoolId, status: "ACTIVE" } }),
    prisma.enrollment.count({
      where: {
        schoolId,
        startDate: { lte: onDate },
        OR: [{ endDate: null }, { endDate: { gte: onDate } }],
      },
    }),
    prisma.attendanceRecord.groupBy({
      by: ["status"],
      where: { schoolId, onDate, periodId: null },
      _count: { _all: true },
    }),
    prisma.leaveRequest.count({
      where: { schoolId, status: "PENDING" },
    }),
    prisma.notice.findMany({
      where: { schoolId },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        status: true,
        publishedAt: true,
        createdAt: true,
      },
    }),
  ]);

  const byStatus = { ...EMPTY_STATUS };
  let markedToday = 0;
  for (const row of attendanceGroups) {
    byStatus[row.status] = row._count._all;
    markedToday += row._count._all;
  }

  return {
    school: {
      id: school.id,
      name: school.name,
      code: school.code,
      timezone: school.timezone,
    },
    today,
    totals: {
      students: totalStudents,
      teachers: totalTeachers,
      activeClasses,
    },
    attendanceToday: {
      expected: expectedToday,
      marked: markedToday,
      unmarked: Math.max(0, expectedToday - markedToday),
      byStatus,
    },
    pendingLeaveCount,
    recentNotices,
  };
}
