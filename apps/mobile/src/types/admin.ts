export type AdminDashboard = {
  school: {
    id: string;
    name: string;
    code: string;
    timezone: string;
  };
  today: string;
  totals: {
    students: number;
    teachers: number;
    activeClasses: number;
  };
  attendanceToday: {
    expected: number;
    marked: number;
    unmarked: number;
    byStatus: {
      PRESENT: number;
      ABSENT: number;
      LATE: number;
      EXCUSED: number;
      HOLIDAY: number;
    };
  };
  pendingLeaveCount: number;
  recentNotices: Array<{
    id: string;
    title: string;
    status: string;
    publishedAt: string | null;
    createdAt: string;
  }>;
};
