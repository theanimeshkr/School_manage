export type Weekday = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";

export const WEEKDAYS: Array<{ id: Exclude<Weekday, "SUN">; label: string; short: string }> = [
  { id: "MON", label: "Monday", short: "Mon" },
  { id: "TUE", label: "Tuesday", short: "Tue" },
  { id: "WED", label: "Wednesday", short: "Wed" },
  { id: "THU", label: "Thursday", short: "Thu" },
  { id: "FRI", label: "Friday", short: "Fri" },
  { id: "SAT", label: "Saturday", short: "Sat" },
];

export type PeriodDefinition = {
  id: string;
  name: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
};

export type TimetableSlot = {
  id: string;
  weekday: Weekday;
  weekdayLabel: string;
  academicYear: { id: string; name: string; status: string };
  period: {
    id: string;
    name: string;
    periodNumber: number;
    startTime: string;
    endTime: string;
    status: string;
  };
  subject: { id: string; name: string; code: string };
  teacher: { id: string; fullName: string; status: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
  teacherAssignmentId: string | null;
  assignmentMissing: boolean;
};

export type TimetableView = {
  academicYear: { id: string; name: string; status: string } | null;
  section: { id: string; name: string; class: { id: string; name: string } } | null;
  teacher: { id: string; fullName: string } | null;
  days: Array<{ weekday: Weekday; label: string; entries: TimetableSlot[] }>;
};

export type TimetableAssignmentOption = {
  id: string;
  teacher: { id: string; fullName: string };
  subject: { id: string; name: string; code: string };
  class: { id: string; name: string };
  section: { id: string; name: string };
};
