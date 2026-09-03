export type TeacherListItem = {
  id: string;
  userId: string;
  fullName: string;
  employeeNumber: string | null;
  mobileNumber: string;
  accountStatus: "ACTIVE" | "INACTIVE";
  assignmentCount: number;
};

export type TeacherAssignment = {
  id: string;
  academicYear: {
    id: string;
    name: string;
    status: string;
  };
  subject: {
    id: string;
    name: string;
    code: string;
  };
  class: {
    id: string;
    name: string;
  };
  section: {
    id: string;
    name: string;
  };
};

export type TeacherDetails = {
  id: string;
  userId: string;
  fullName: string;
  employeeNumber: string | null;
  mobileNumber: string;
  accountStatus: "ACTIVE" | "INACTIVE";
  dateOfBirth: string | null;
  gender: string | null;
  profileImageUrl: string | null;
  createdAt: string;
  assignments: TeacherAssignment[];
};

export type TeacherDashboard = {
  teacher: {
    fullName: string;
    status: "ACTIVE" | "INACTIVE";
  };
  academicYear: {
    name: string;
    status: string;
  } | null;
  assignments: Array<{
    subject: { name: string };
    class: { name: string };
    section: { name: string };
  }>;
  summary: {
    subjects: number;
    sections: number;
  };
};

