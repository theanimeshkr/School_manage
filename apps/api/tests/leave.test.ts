import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { utcDateOnly } from "../src/lib/dates.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  student: { findFirst: vi.fn() },
  teacher: { findFirst: vi.fn() },
  enrollment: { findFirst: vi.fn() },
  leaveRequest: {
    create: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  auditLog: { create: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const OTHER = "33333333-3333-4333-8333-333333333334";
const MID = "44444444-4444-4444-8444-444444444444";
const STUDENT_ID = "dddd1111-1111-4111-8111-111111111111";
const TEACHER_ID = "eeee1111-1111-4111-8111-111111111111";
const ENR_ID = "ffff1111-1111-4111-8111-111111111111";
const LEAVE_ID = "aaaa1111-1111-4111-8111-111111111111";
const LEAVE_2 = "aaaa2222-2222-4222-8222-222222222222";

const app = createApp();

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A, sub = USER) {
  return signAccessToken({ sub, sid: schoolId, mid: MID, role });
}

function membership(
  role: "ADMIN" | "TEACHER" | "STUDENT",
  schoolId = SCHOOL_A,
  userId = USER,
) {
  return {
    id: MID,
    userId,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

function leaveRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LEAVE_ID,
    schoolId: SCHOOL_A,
    requesterType: "STUDENT",
    requesterUserId: USER,
    enrollmentId: ENR_ID,
    startDate: utcDateOnly("2026-09-10"),
    endDate: utcDateOnly("2026-09-12"),
    reason: "Family function",
    status: "PENDING",
    decisionNote: null,
    decidedByUserId: null,
    createdAt: new Date("2026-09-01T10:00:00.000Z"),
    updatedAt: new Date("2026-09-01T10:00:00.000Z"),
    requester: {
      id: USER,
      studentProfiles: [{ fullName: "Demo Student" }],
      teacherProfiles: [],
    },
    ...overrides,
  };
}

describe("leave requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.auditLog.create.mockResolvedValue({});
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID });
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID });
    prisma.enrollment.findFirst.mockResolvedValue({ id: ENR_ID });
    prisma.leaveRequest.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      leaveRow({
        ...data,
        requester: {
          id: USER,
          studentProfiles: data.requesterType === "STUDENT" ? [{ fullName: "Demo Student" }] : [],
          teacherProfiles: data.requesterType === "TEACHER" ? [{ fullName: "Demo Teacher" }] : [],
        },
      }),
    );
    prisma.leaveRequest.findMany.mockResolvedValue([leaveRow()]);
    prisma.leaveRequest.findFirst.mockResolvedValue(leaveRow());
    prisma.leaveRequest.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
      leaveRow({ ...data }),
    );
  });

  describe("POST /api/v1/leave-requests", () => {
    it("lets a STUDENT create a leave request for themselves", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({ startDate: "2026-09-10", endDate: "2026-09-12", reason: "Family function" });
      expect(res.status).toBe(201);
      expect(res.body.leave).toMatchObject({
        status: "PENDING",
        startDate: "2026-09-10",
        endDate: "2026-09-12",
        reason: "Family function",
        requesterType: "STUDENT",
        requesterName: "Demo Student",
      });
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.requesterUserId).toBe(USER);
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "leave.created" }),
        }),
      );
    });

    it("lets a TEACHER create their own leave request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      const res = await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({ startDate: "2026-09-15", endDate: "2026-09-15", reason: "Medical" });
      expect(res.status).toBe(201);
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.requesterType).toBe("TEACHER");
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.enrollmentId).toBeUndefined();
    });

    it("forbids ADMIN from creating leave via this endpoint", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ startDate: "2026-09-10", endDate: "2026-09-12", reason: "x" });
      expect(res.status).toBe(403);
    });

    it("rejects end before start", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({ startDate: "2026-09-12", endDate: "2026-09-10", reason: "oops" });
      expect(res.status).toBe(400);
    });

    it("rejects invalid dates", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({ startDate: "10-09-2026", endDate: "2026-09-12", reason: "oops" });
      expect(res.status).toBe(400);
    });

    it("ignores client-supplied enrollmentId and studentId", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      await request(app)
        .post("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({
          startDate: "2026-09-10",
          endDate: "2026-09-12",
          reason: "Family function",
          enrollmentId: "bbbb1111-1111-4111-8111-111111111111",
          studentId: "bbbb2222-2222-4222-8222-222222222222",
        });
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.enrollmentId).toBe(ENR_ID);
      expect(prisma.leaveRequest.create.mock.calls[0][0].data.requesterUserId).toBe(USER);
    });
  });

  describe("GET /api/v1/leave-requests", () => {
    it("lists only the authenticated student's own requests", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(prisma.leaveRequest.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        requesterUserId: USER,
      });
      expect(res.body.leaves[0].startDate).toBe("2026-09-10");
    });

    it("lets ADMIN list school requests with status filter", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .get("/api/v1/leave-requests")
        .query({ status: "PENDING", requesterType: "STUDENT" })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(200);
      expect(prisma.leaveRequest.findMany.mock.calls[0][0].where).toMatchObject({
        schoolId: SCHOOL_A,
        status: "PENDING",
        requesterType: "STUDENT",
      });
    });
  });

  describe("GET /api/v1/leave-requests/:leaveId", () => {
    it("allows owner to read own request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .get(`/api/v1/leave-requests/${LEAVE_ID}`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.leave.id).toBe(LEAVE_ID);
    });

    it("forbids another student from reading the request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT", SCHOOL_A, OTHER));
      prisma.leaveRequest.findFirst.mockResolvedValue(leaveRow({ requesterUserId: USER }));
      const res = await request(app)
        .get(`/api/v1/leave-requests/${LEAVE_ID}`)
        .set("Authorization", `Bearer ${token("STUDENT", SCHOOL_A, OTHER)}`);
      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/v1/leave-requests/:leaveId/decide", () => {
    it("lets ADMIN approve a pending request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.leaveRequest.update.mockResolvedValue(
        leaveRow({ status: "APPROVED", decidedByUserId: USER, decisionNote: null }),
      );
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "APPROVED" });
      expect(res.status).toBe(200);
      expect(res.body.leave.status).toBe("APPROVED");
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "leave.approved" }),
        }),
      );
    });

    it("requires a rejection note", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "REJECTED" });
      expect(res.status).toBe(400);
    });

    it("lets ADMIN reject with a note", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.leaveRequest.update.mockResolvedValue(
        leaveRow({ status: "REJECTED", decidedByUserId: USER, decisionNote: "Insufficient detail" }),
      );
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "REJECTED", note: "Insufficient detail" });
      expect(res.status).toBe(200);
      expect(res.body.leave.status).toBe("REJECTED");
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "leave.rejected" }),
        }),
      );
    });

    it("forbids TEACHER from deciding", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("TEACHER")}`)
        .send({ status: "APPROVED" });
      expect(res.status).toBe(403);
    });

    it("forbids STUDENT from deciding", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("STUDENT")}`)
        .send({ status: "APPROVED" });
      expect(res.status).toBe(403);
    });

    it("rejects deciding a non-pending request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.leaveRequest.findFirst.mockResolvedValue(leaveRow({ status: "APPROVED" }));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "REJECTED", note: "too late" });
      expect(res.status).toBe(409);
    });

    it("is idempotent when approving an already approved request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.leaveRequest.findFirst.mockResolvedValue(leaveRow({ status: "APPROVED" }));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/decide`)
        .set("Authorization", `Bearer ${token("ADMIN")}`)
        .send({ status: "APPROVED" });
      expect(res.status).toBe(200);
      expect(prisma.leaveRequest.update).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/v1/leave-requests/:leaveId/cancel", () => {
    it("lets the owner cancel a pending request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
      prisma.leaveRequest.update.mockResolvedValue(leaveRow({ status: "CANCELLED" }));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/cancel`)
        .set("Authorization", `Bearer ${token("STUDENT")}`);
      expect(res.status).toBe(200);
      expect(res.body.leave.status).toBe("CANCELLED");
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: "leave.cancelled" }),
        }),
      );
    });

    it("forbids cancelling another user's request", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT", SCHOOL_A, OTHER));
      prisma.leaveRequest.findFirst.mockResolvedValue(leaveRow({ requesterUserId: USER }));
      const res = await request(app)
        .post(`/api/v1/leave-requests/${LEAVE_ID}/cancel`)
        .set("Authorization", `Bearer ${token("STUDENT", SCHOOL_A, OTHER)}`);
      expect(res.status).toBe(403);
    });
  });

  describe("security", () => {
    it("returns 401 without auth", async () => {
      const res = await request(app).get("/api/v1/leave-requests");
      expect(res.status).toBe(401);
    });

    it("rejects a forged school JWT", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
      const res = await request(app)
        .get("/api/v1/leave-requests")
        .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
      expect(res.status).toBe(401);
    });

    it("scopes admin list to membership school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      await request(app)
        .get("/api/v1/leave-requests")
        .query({ schoolId: SCHOOL_B })
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(prisma.leaveRequest.findMany.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    });

    it("returns 404 for leave outside the school", async () => {
      prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
      prisma.leaveRequest.findFirst.mockResolvedValue(null);
      const res = await request(app)
        .get(`/api/v1/leave-requests/${LEAVE_2}`)
        .set("Authorization", `Bearer ${token("ADMIN")}`);
      expect(res.status).toBe(404);
    });
  });
});
