export type AttendanceStatus = "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" | "HOLIDAY";

export type AttendanceClassOption = {
  academicYearId: string | null;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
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

/** Response from GET /api/v1/attendance/me (identity from auth membership). */
export type StudentAttendanceRecord = {
  id: string;
  date: string;
  status: AttendanceStatus;
  className: string;
  sectionName: string;
  academicYearId: string;
  academicYearName: string;
};

export type StudentAttendanceSummary = {
  total: number;
  marked: number;
  unmarked: number;
  PRESENT: number;
  ABSENT: number;
  LATE: number;
  EXCUSED: number;
  HOLIDAY: number;
  percentage: number | null;
};

export type StudentAttendanceMe = {
  records: StudentAttendanceRecord[];
  summary: StudentAttendanceSummary;
};

export type AttendanceRevisionItem = {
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
