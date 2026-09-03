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
