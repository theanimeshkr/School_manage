import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { hashOtp } from "../src/lib/crypto.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), findFirst: vi.fn(), findFirstOrThrow: vi.fn(), update: vi.fn(), create: vi.fn() },
  teacher: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  teacherAssignment: { update: vi.fn(), create: vi.fn(), delete: vi.fn(), updateMany: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  refreshSession: {
    updateMany: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  otpChallenge: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";
import { requestLoginOtp, verifyLoginOtp } from "../src/modules/identity/service.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const ADMIN_USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const TEACHER_ID = "55555555-5555-4555-8555-555555555555";
const TEACHER_USER = "66666666-6666-4666-8666-666666666666";
const OTHER_USER = "77777777-7777-4777-8777-777777777777";
const ASSIGNMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MOBILE = "+919876543210";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A, sub = ADMIN_USER) {
  return signAccessToken({ sub, sid: schoolId, mid: MID, role });
}

function membership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A, userId = ADMIN_USER) {
  return {
    id: MID,
    userId,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

function detailRow(accountStatus: "ACTIVE" | "INACTIVE") {
  return {
    id: TEACHER_ID,
    fullName: "Priya Sharma",
    employeeNumber: "T-202",
    dateOfBirth: new Date("1988-04-12"),
    gender: "Female",
    profileFileId: null,
    createdAt: new Date("2026-04-01"),
    user: {
      id: TEACHER_USER,
      mobileNumber: MOBILE,
      status: accountStatus,
    },
    assignments: [
      {
        id: ASSIGNMENT_ID,
        academicYear: { id: "y1", name: "2026-27", status: "ACTIVE" },
        subject: { id: "sub1", name: "Mathematics", code: "MATH" },
        section: {
          id: "s1",
          name: "A",
          class: { id: "c1", name: "Grade 10" },
        },
      },
    ],
  };
}

describe("PATCH /api/v1/teachers/:teacherId/status", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return arg(prisma);
      if (Array.isArray(arg)) return Promise.all(arg);
      throw new Error("unexpected transaction");
    });
    prisma.user.update.mockResolvedValue({});
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 2 });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(403);
  });

  it("does not let a cross-school ADMIN change status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(404);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where).toEqual({
      id: TEACHER_ID,
      schoolId: SCHOOL_B,
      deletedAt: null,
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(404);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("allows ADMIN to deactivate an active teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({
        id: TEACHER_ID,
        userId: TEACHER_USER,
        user: { status: "ACTIVE" },
      })
      .mockResolvedValueOnce(detailRow("INACTIVE"));

    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE", schoolId: SCHOOL_B, userId: OTHER_USER, role: "ADMIN" });

    expect(res.status).toBe(200);
    expect(res.body.teacher.accountStatus).toBe("INACTIVE");
    expect(res.body.teacher.id).toBe(TEACHER_ID);
    expect(res.body.teacher.userId).toBe(TEACHER_USER);
    expect(res.body.teacher.employeeNumber).toBe("T-202");
    expect(res.body.teacher.mobileNumber).toBe(MOBILE);
    expect(res.body.teacher.fullName).toBe("Priya Sharma");
    expect(res.body.teacher.dateOfBirth).toBe("1988-04-12");
    expect(res.body.teacher.gender).toBe("Female");
    expect(res.body.teacher.assignments).toEqual([
      expect.objectContaining({
        id: ASSIGNMENT_ID,
        subject: expect.objectContaining({ name: "Mathematics" }),
      }),
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/password|otp|refresh|jwt|secret|hash/i);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: TEACHER_USER },
      data: { status: "INACTIVE" },
    });
    expect(prisma.user.update.mock.calls[0][0].data.mobileVerified).toBeUndefined();
    expect(prisma.user.update.mock.calls[0][0].data.mobileNumber).toBeUndefined();
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.teacher.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: TEACHER_USER, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    const revokedUsers = prisma.refreshSession.updateMany.mock.calls.map(
      (c: [{ where: { userId: string } }]) => c[0].where.userId,
    );
    expect(revokedUsers).toEqual([TEACHER_USER]);
    expect(revokedUsers).not.toContain(ADMIN_USER);
    expect(revokedUsers).not.toContain(OTHER_USER);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: ADMIN_USER,
        action: "teacher.account_deactivated",
        entityType: "Teacher",
        entityId: TEACHER_ID,
        metadata: { previousStatus: "ACTIVE", newStatus: "INACTIVE" },
      }),
    });
    const meta = JSON.stringify(prisma.auditLog.create.mock.calls[0][0].data.metadata);
    expect(meta).not.toContain(MOBILE);
  });

  it("allows ADMIN to reactivate an inactive teacher without restoring sessions or sending OTP", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({
        id: TEACHER_ID,
        userId: TEACHER_USER,
        user: { status: "INACTIVE" },
      })
      .mockResolvedValueOnce(detailRow("ACTIVE"));

    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });

    expect(res.status).toBe(200);
    expect(res.body.teacher.accountStatus).toBe("ACTIVE");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: TEACHER_USER },
      data: { status: "ACTIVE" },
    });
    expect(prisma.refreshSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.refreshSession.create).not.toHaveBeenCalled();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "teacher.account_activated",
        metadata: { previousStatus: "INACTIVE", newStatus: "ACTIVE" },
      }),
    });
  });

  it("handles repeated deactivation without corrupting data", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({
        id: TEACHER_ID,
        userId: TEACHER_USER,
        user: { status: "INACTIVE" },
      })
      .mockResolvedValueOnce(detailRow("INACTIVE"));

    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });

    expect(res.status).toBe(200);
    expect(res.body.teacher.accountStatus).toBe("INACTIVE");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("handles repeated activation without unnecessary writes", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({
        id: TEACHER_ID,
        userId: TEACHER_USER,
        user: { status: "ACTIVE" },
      })
      .mockResolvedValueOnce(detailRow("ACTIVE"));

    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });

    expect(res.status).toBe(200);
    expect(res.body.teacher.accountStatus).toBe("ACTIVE");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshSession.create).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("ignores client-supplied schoolId for authorization", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst
      .mockResolvedValueOnce({
        id: TEACHER_ID,
        userId: TEACHER_USER,
        user: { status: "ACTIVE" },
      })
      .mockResolvedValueOnce(detailRow("INACTIVE"));
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE", schoolId: SCHOOL_B });
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.auditLog.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
  });

  it("does not leave a partial change when the transaction fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({
      id: TEACHER_ID,
      userId: TEACHER_USER,
      user: { status: "ACTIVE" },
    });
    prisma.$transaction.mockRejectedValue(new Error("db down"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "INACTIVE" });
    expect(res.status).toBe(500);
    expect(res.body.error.message).toBe("Something went wrong");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.refreshSession.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});

describe("auth after teacher account status change", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.otpChallenge.findFirst.mockResolvedValue(null);
    prisma.auditLog.create.mockResolvedValue({});
  });

  it("does not send OTP for an inactive account (uniform response)", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: TEACHER_USER,
      mobileNumber: MOBILE,
      status: "INACTIVE",
    });
    const result = await requestLoginOtp(MOBILE);
    expect(result.message).toMatch(/OTP has been sent/);
    expect(result.devOtp).toBeUndefined();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
  });

  it("rejects OTP verification for an inactive account without leaking status", async () => {
    const challengeId = "c1111111-1111-4111-8111-111111111111";
    const code = "123456";
    prisma.otpChallenge.findFirst.mockResolvedValue({
      id: challengeId,
      codeHash: hashOtp(code, challengeId),
      expiresAt: new Date(Date.now() + 60_000),
      attemptCount: 0,
      maxAttempts: 5,
      consumedAt: null,
    });
    prisma.user.findUnique.mockResolvedValue({
      id: TEACHER_USER,
      status: "INACTIVE",
      memberships: [],
    });
    await expect(verifyLoginOtp(MOBILE, code)).rejects.toMatchObject({
      status: 401,
      code: "invalid_or_expired",
    });
    expect(prisma.refreshSession.create).not.toHaveBeenCalled();
  });

  it("allows OTP request after reactivation", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: TEACHER_USER,
      mobileNumber: MOBILE,
      mobileVerified: false,
      status: "ACTIVE",
    });
    prisma.otpChallenge.create.mockResolvedValue({ id: "challenge-1" });
    prisma.otpChallenge.update.mockResolvedValue({});
    const result = await requestLoginOtp(MOBILE);
    expect(prisma.otpChallenge.create).toHaveBeenCalled();
    expect(result.message).toMatch(/OTP has been sent/);
  });

  it("rejects refresh of a revoked teacher session", async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: "rs1",
      userId: TEACHER_USER,
      membershipId: "m1",
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "x".repeat(24) });
    expect(res.status).toBe(401);
    expect(prisma.refreshSession.create).not.toHaveBeenCalled();
  });

  it("rejects refresh when the user is inactive even if a session row remains", async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: "rs1",
      userId: TEACHER_USER,
      membershipId: "m1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    prisma.$transaction.mockImplementation(async (ops: unknown) => {
      if (Array.isArray(ops)) return Promise.all(ops);
    });
    prisma.refreshSession.update.mockResolvedValue({});
    prisma.refreshSession.create.mockResolvedValue({});
    prisma.schoolMembership.findFirstOrThrow.mockResolvedValue({
      id: "m1",
      userId: TEACHER_USER,
      schoolId: SCHOOL_A,
      status: "ACTIVE",
      role: "TEACHER",
      school: { name: "Demo", code: "DEMO", timezone: "Asia/Kolkata", id: SCHOOL_A },
      user: { status: "INACTIVE" },
    });
    const res = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: "x".repeat(24) });
    expect(res.status).toBe(401);
  });
});
