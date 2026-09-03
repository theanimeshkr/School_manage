export const ROLES = ["STUDENT", "TEACHER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const OTP_PURPOSES = ["LOGIN", "MOBILE_CHANGE"] as const;
export type OtpPurpose = (typeof OTP_PURPOSES)[number];

export const ENROLLMENT_STATUSES = [
  "ACTIVE",
  "TRANSFERRED",
  "PROMOTED",
  "COMPLETED",
  "WITHDRAWN",
] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const ATTENDANCE_STATUSES = [
  "PRESENT",
  "ABSENT",
  "LATE",
  "EXCUSED",
  "HOLIDAY",
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
