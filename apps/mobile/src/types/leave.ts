export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type LeaveRequesterType = "STUDENT" | "TEACHER";

export type LeaveRequestItem = {
  id: string;
  requesterType: LeaveRequesterType;
  requesterUserId: string;
  requesterName: string | null;
  enrollmentId: string | null;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  decisionNote: string | null;
  decidedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
};
