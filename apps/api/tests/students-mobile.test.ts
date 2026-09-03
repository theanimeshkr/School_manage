import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  student: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  enrollment: { update: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  mobileNumberChange: { create: vi.fn() },
  refreshSession: { updateMany: vi.fn(), findUnique: vi.fn() },
  otpChallenge: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";
import { requestLoginOtp } from "../src/modules/identity/service.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const ADMIN_USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const STUDENT_ID = "55555555-5555-4555-8555-555555555555";
const STUDENT_USER = "66666666-6666-4666-8666-666666666666";
const OTHER_USER = "77777777-7777-4777-8777-777777777777";

const OLD_MOBILE = "+919876543210";
const NEW_MOBILE = "+919111111111";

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

const targetUser = {
  id: STUDENT_USER,
  mobileNumber: OLD_MOBILE,
  mobileVerified: true,
  status: "ACTIVE",
};

const detailRow = {
  id: STUDENT_ID,
  fullName: "Asha Kumar",
  admissionNumber: "A-101",
  dateOfBirth: new Date("2010-01-15"),
  gender: "Female",
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: STUDENT_USER,
    mobileNumber: NEW_MOBILE,
    status: "ACTIVE",
  },
  enrollments: [
    {
      id: "e1111111-1111-4111-8111-111111111111",
      status: "ACTIVE",
      startDate: new Date("2026-04-01"),
      endDate: null,
      academicYear: { id: "y1", name: "2026-27" },
      class: { id: "c1", name: "Grade 10" },
      section: { id: "s1", name: "A" },
    },
  ],
};

describe("PATCH /api/v1/students/:studentId/mobile", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (ops: unknown) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      throw new Error("unexpected interactive transaction");
    });
    prisma.user.update.mockResolvedValue({});
    prisma.mobileNumberChange.create.mockResolvedValue({});
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 2 });
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  function mockSuccessfulLookups() {
    prisma.student.findFirst
      .mockResolvedValueOnce({ id: STUDENT_ID, userId: STUDENT_USER })
      .mockResolvedValueOnce(detailRow);
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === STUDENT_USER) return targetUser;
      if (where.mobileNumber === NEW_MOBILE) return null;
      return null;
    });
  }

  it("returns 401 without a token", async () => {
    const res = await request(app).patch(`/api/v1/students/${STUDENT_ID}/mobile`).send({
      mobileNumber: "9111111111",
    });
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("does not let a cross-school ADMIN change the student", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.student.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(404);
    expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
      id: STUDENT_ID,
      schoolId: SCHOOL_B,
      deletedAt: null,
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("allows ADMIN in the same school to change the number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        mobileNumber: "9111111111",
        schoolId: SCHOOL_B,
        userId: OTHER_USER,
        studentId: "not-used",
        role: "ADMIN",
      });
    expect(res.status).toBe(200);
    expect(res.body.student.id).toBe(STUDENT_ID);
    expect(res.body.student.userId).toBe(STUDENT_USER);
    expect(res.body.student.admissionNumber).toBe("A-101");
    expect(res.body.student.fullName).toBe("Asha Kumar");
    expect(res.body.student.currentEnrollment.id).toBe("e1111111-1111-4111-8111-111111111111");
    expect(prisma.student.create).not.toHaveBeenCalled();
    expect(prisma.student.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.update).not.toHaveBeenCalled();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: STUDENT_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("normalizes 10-digit Indian numbers before uniqueness and storage", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { mobileNumber: NEW_MOBILE } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: STUDENT_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("normalizes +91 numbers the same way", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "+919111111111" });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: STUDENT_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("returns 409 when the number already belongs to another account", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, userId: STUDENT_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === STUDENT_USER) return targetUser;
      if (where.mobileNumber === NEW_MOBILE) return { id: OTHER_USER, mobileNumber: NEW_MOBILE };
      return null;
    });
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("conflict");
    expect(res.body.error.message).toBe("This mobile number is already assigned");
    expect(JSON.stringify(res.body)).not.toContain(OTHER_USER);
  });

  it("returns 409 on a unique-constraint race", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, userId: STUDENT_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === STUDENT_USER) return targetUser;
      return null;
    });
    prisma.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("This mobile number is already assigned");
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid mobile number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, userId: STUDENT_USER });
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "123" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_mobile");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("revokes only the student's refresh sessions", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: STUDENT_USER, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    const whereUserIds = prisma.refreshSession.updateMany.mock.calls.map(
      (c: [{ where: { userId: string } }]) => c[0].where.userId,
    );
    expect(whereUserIds).not.toContain(ADMIN_USER);
  });

  it("writes student.mobile_number_changed without storing full numbers in audit metadata", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: ADMIN_USER,
        action: "student.mobile_number_changed",
        entityType: "Student",
        entityId: STUDENT_ID,
        metadata: { fields: ["mobileNumber"] },
      }),
    });
    const meta = JSON.stringify(prisma.auditLog.create.mock.calls[0][0].data.metadata);
    expect(meta).not.toContain(OLD_MOBILE);
    expect(meta).not.toContain(NEW_MOBILE);
  });

  it("does not leave a partial change when the transaction fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, userId: STUDENT_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => {
      if (where.id === STUDENT_USER) return targetUser;
      return null;
    });
    prisma.$transaction.mockRejectedValue(new Error("db down"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(500);
    expect(res.body.error.message).toBe("Something went wrong");
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalled();
    const ops = prisma.$transaction.mock.calls[0][0] as unknown[];
    expect(ops).toHaveLength(3);
  });

  it("ignores client-supplied schoolId for authorization", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111", schoolId: SCHOOL_B });
    expect(prisma.student.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.auditLog.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
  });
});

describe("OTP after student mobile change", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prisma.otpChallenge.findFirst.mockResolvedValue(null);
    prisma.auditLog.create.mockResolvedValue({});
  });

  it("does not send OTP for the old number once it is no longer on the account", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    const result = await requestLoginOtp(OLD_MOBILE);
    expect(result.message).toMatch(/OTP has been sent/);
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
  });

  it("can request OTP on the newly assigned unverified number", async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: STUDENT_USER,
      mobileNumber: NEW_MOBILE,
      mobileVerified: false,
      status: "ACTIVE",
    });
    prisma.otpChallenge.create.mockResolvedValue({ id: "challenge-1" });
    prisma.otpChallenge.update.mockResolvedValue({});
    const result = await requestLoginOtp(NEW_MOBILE);
    expect(prisma.otpChallenge.create).toHaveBeenCalled();
    expect(result.message).toMatch(/OTP has been sent/);
  });
});
