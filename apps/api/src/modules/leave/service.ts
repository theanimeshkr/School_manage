import type { LeaveRequesterType, LeaveStatus, Role } from "@prisma/client";
import { prisma } from "../../db.js";
import { AppError } from "../../http/errors.js";
import { isoDateOnly, parseCalendarDate } from "../../lib/dates.js";
import { writeAudit } from "../audit/service.js";

type AuthActor = {
  schoolId: string;
  userId: string;
  role: Role;
};

export type LeaveListItem = {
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

function mapLeave(
  row: {
    id: string;
    requesterType: LeaveRequesterType;
    requesterUserId: string;
    enrollmentId: string | null;
    startDate: Date;
    endDate: Date;
    reason: string;
    status: LeaveStatus;
    decisionNote: string | null;
    decidedByUserId: string | null;
    createdAt: Date;
    updatedAt: Date;
    requester: {
      studentProfiles: Array<{ fullName: string }>;
      teacherProfiles: Array<{ fullName: string }>;
    };
  },
): LeaveListItem {
  const name =
    row.requesterType === "STUDENT"
      ? row.requester.studentProfiles[0]?.fullName ?? null
      : row.requester.teacherProfiles[0]?.fullName ?? null;
  return {
    id: row.id,
    requesterType: row.requesterType,
    requesterUserId: row.requesterUserId,
    requesterName: name,
    enrollmentId: row.enrollmentId,
    startDate: isoDateOnly(row.startDate),
    endDate: isoDateOnly(row.endDate),
    reason: row.reason,
    status: row.status,
    decisionNote: row.decisionNote,
    decidedByUserId: row.decidedByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const leaveInclude = (schoolId: string) =>
  ({
    requester: {
      select: {
        id: true,
        studentProfiles: {
          where: { schoolId, deletedAt: null },
          select: { fullName: true },
          take: 1,
        },
        teacherProfiles: {
          where: { schoolId, deletedAt: null },
          select: { fullName: true },
          take: 1,
        },
      },
    },
  }) as const;


export async function createLeaveRequest(
  actor: AuthActor,
  input: { startDate: string; endDate: string; reason: string },
) {
  if (actor.role !== "STUDENT" && actor.role !== "TEACHER") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const startDate = parseCalendarDate(input.startDate);
  const endDate = parseCalendarDate(input.endDate);
  if (isoDateOnly(endDate) < isoDateOnly(startDate)) {
    throw new AppError(400, "End date cannot be before start date", "invalid_date");
  }

  const reason = input.reason.trim();
  if (reason.length < 2 || reason.length > 1000) {
    throw new AppError(400, "Reason must be between 2 and 1000 characters", "invalid_reason");
  }

  let enrollmentId: string | undefined;
  if (actor.role === "STUDENT") {
    const student = await prisma.student.findFirst({
      where: { schoolId: actor.schoolId, userId: actor.userId, deletedAt: null, status: "ACTIVE" },
      select: { id: true },
    });
    if (!student) {
      throw new AppError(400, "Student profile not found", "invalid_student");
    }
    const enrollment = await prisma.enrollment.findFirst({
      where: { schoolId: actor.schoolId, studentId: student.id, status: "ACTIVE" },
      select: { id: true },
    });
    if (!enrollment) {
      throw new AppError(400, "No active enrollment found for leave", "invalid_enrollment");
    }
    enrollmentId = enrollment.id;
  } else {
    const teacher = await prisma.teacher.findFirst({
      where: { schoolId: actor.schoolId, userId: actor.userId, deletedAt: null, status: "ACTIVE" },
      select: { id: true },
    });
    if (!teacher) {
      throw new AppError(400, "Teacher profile not found", "invalid_teacher");
    }
  }

  const created = await prisma.leaveRequest.create({
    data: {
      schoolId: actor.schoolId,
      requesterType: actor.role === "STUDENT" ? "STUDENT" : "TEACHER",
      requesterUserId: actor.userId,
      enrollmentId,
      startDate,
      endDate,
      reason,
      status: "PENDING",
    },
    include: leaveInclude(actor.schoolId),
  });

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: "leave.created",
    entityType: "LeaveRequest",
    entityId: created.id,
    metadata: {
      requesterType: created.requesterType,
      startDate: isoDateOnly(startDate),
      endDate: isoDateOnly(endDate),
    },
  });

  return mapLeave(created);
}

export async function listLeaveRequests(
  actor: AuthActor,
  query: {
    status?: LeaveStatus | "ALL";
    requesterType?: LeaveRequesterType;
    cursor?: string;
    take?: number;
  } = {},
) {
  const take = Math.min(Math.max(query.take ?? 30, 1), 50);
  const status =
    query.status && query.status !== "ALL" ? (query.status as LeaveStatus) : undefined;

  const where =
    actor.role === "ADMIN"
      ? {
          schoolId: actor.schoolId,
          ...(status ? { status } : {}),
          ...(query.requesterType ? { requesterType: query.requesterType } : {}),
        }
      : {
          schoolId: actor.schoolId,
          requesterUserId: actor.userId,
          ...(status ? { status } : {}),
        };

  const rows = await prisma.leaveRequest.findMany({
    where,
    include: leaveInclude(actor.schoolId),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
  });

  const hasMore = rows.length > take;
  const page = hasMore ? rows.slice(0, take) : rows;
  return {
    leaves: page.map(mapLeave),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getLeaveRequest(actor: AuthActor, leaveId: string) {
  const leave = await prisma.leaveRequest.findFirst({
    where: { id: leaveId, schoolId: actor.schoolId },
    include: leaveInclude(actor.schoolId),
  });
  if (!leave) {
    throw new AppError(404, "Not found", "not_found");
  }
  if (actor.role !== "ADMIN" && leave.requesterUserId !== actor.userId) {
    throw new AppError(403, "Forbidden", "forbidden");
  }
  return mapLeave(leave);
}

export async function decideLeaveRequest(
  actor: AuthActor,
  leaveId: string,
  input: { status: "APPROVED" | "REJECTED"; note?: string },
) {
  if (actor.role !== "ADMIN") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const leave = await prisma.leaveRequest.findFirst({
    where: { id: leaveId, schoolId: actor.schoolId },
    include: leaveInclude(actor.schoolId),
  });
  if (!leave) {
    throw new AppError(404, "Not found", "not_found");
  }

  if (leave.status === input.status) {
    return mapLeave(leave);
  }
  if (leave.status !== "PENDING") {
    throw new AppError(409, "Only pending leave requests can be decided", "invalid_status");
  }

  const note = input.note?.trim() ? input.note.trim().slice(0, 500) : null;
  if (input.status === "REJECTED" && (!note || note.length < 2)) {
    throw new AppError(400, "A rejection note is required", "invalid_note");
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: leave.id },
    data: {
      status: input.status,
      decidedByUserId: actor.userId,
      decisionNote: note,
    },
    include: leaveInclude(actor.schoolId),
  });

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: input.status === "APPROVED" ? "leave.approved" : "leave.rejected",
    entityType: "LeaveRequest",
    entityId: leave.id,
    metadata: { status: input.status },
  });

  return mapLeave(updated);
}

export async function cancelLeaveRequest(actor: AuthActor, leaveId: string) {
  if (actor.role !== "STUDENT" && actor.role !== "TEACHER") {
    throw new AppError(403, "Forbidden", "forbidden");
  }

  const leave = await prisma.leaveRequest.findFirst({
    where: { id: leaveId, schoolId: actor.schoolId },
    include: leaveInclude(actor.schoolId),
  });
  if (!leave) {
    throw new AppError(404, "Not found", "not_found");
  }
  if (leave.requesterUserId !== actor.userId) {
    throw new AppError(403, "Forbidden", "forbidden");
  }
  if (leave.status === "CANCELLED") {
    return mapLeave(leave);
  }
  if (leave.status !== "PENDING") {
    throw new AppError(409, "Only pending leave requests can be cancelled", "invalid_status");
  }

  const updated = await prisma.leaveRequest.update({
    where: { id: leave.id },
    data: { status: "CANCELLED" },
    include: leaveInclude(actor.schoolId),
  });

  await writeAudit({
    schoolId: actor.schoolId,
    actorUserId: actor.userId,
    action: "leave.cancelled",
    entityType: "LeaveRequest",
    entityId: leave.id,
  });

  return mapLeave(updated);
}
