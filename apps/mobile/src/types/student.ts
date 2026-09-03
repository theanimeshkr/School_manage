export type StudentListItem = {
  id: string;
  userId: string;
  fullName: string;
  admissionNumber: string;
  mobileNumber: string;
  accountStatus: "ACTIVE" | "INACTIVE";
  classId: string | null;
  className: string | null;
  sectionId: string | null;
  sectionName: string | null;
};

export type ClassOption = {
  id: string;
  name: string;
  sections: Array<{ id: string; name: string }>;
};

export type StudentDetails = {
  id: string;
  userId: string;
  fullName: string;
  admissionNumber: string;
  mobileNumber: string;
  accountStatus: "ACTIVE" | "INACTIVE";
  dateOfBirth: string | null;
  gender: string | null;
  profileImageUrl: string | null;
  createdAt: string;
  currentEnrollment: {
    id: string;
    status: string;
    startDate: string;
    endDate: string | null;
    academicYearId: string;
    academicYearName: string;
    classId: string;
    className: string;
    sectionId: string;
    sectionName: string;
  } | null;
};

export type EnrollmentHistoryItem = {
  academicYearName: string;
  academicYearStatus: string;
  className: string;
  sectionName: string;
  status: string;
  startDate: string;
  endDate: string | null;
  current: boolean;
};
