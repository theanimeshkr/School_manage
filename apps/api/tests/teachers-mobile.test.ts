import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  teacher: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  teacherAssignment: { update: vi.fn(), create: vi.fn(), delete: vi.fn(), updateMany: vi.fn() },
  user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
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
const TEACHER_ID = "55555555-5555-4555-8555-555555555555";
const TEACHER_USER = "66666666-6666-4666-8666-666666666666";
const OTHER_USER = "77777777-7777-4777-8777-777777777777";
const ASSIGNMENT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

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
  id: TEACHER_USER,
  mobileNumber: OLD_MOBILE,
  mobileVerified: true,
  status: "ACTIVE",
};

const detailRow = {
  id: TEACHER_ID,
  fullName: "Priya Sharma",
  employeeNumber: "T-202",
  dateOfBirth: new Date("1988-04-12"),
  gender: "Female",
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: TEACHER_USER,
    mobileNumber: NEW_MOBILE,
    status: "ACTIVE",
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

describe("PATCH /api/v1/teachers/:teacherId/mobile", () => {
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
    prisma.teacher.findFirst
      .mockResolvedValueOnce({ id: TEACHER_ID, userId: TEACHER_USER })
      .mockResolvedValueOnce(detailRow);
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === TEACHER_USER) return targetUser;
      if (where.mobileNumber === NEW_MOBILE) return null;
      return null;
    });
  }

  it("returns 401 without a token", async () => {
    const res = await request(app).patch(`/api/v1/teachers/${TEACHER_ID}/mobile`).send({
      mobileNumber: "9111111111",
    });
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("does not let a cross-school ADMIN change the teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ mobileNumber: "9111111111" });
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
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(404);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("allows ADMIN in the same school to change the number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        mobileNumber: "9111111111",
        schoolId: SCHOOL_B,
        userId: OTHER_USER,
        teacherId: "not-used",
        role: "ADMIN",
      });
    expect(res.status).toBe(200);
    expect(res.body.teacher).toMatchObject({
      id: TEACHER_ID,
      userId: TEACHER_USER,
      fullName: "Priya Sharma",
      employeeNumber: "T-202",
      dateOfBirth: "1988-04-12",
      gender: "Female",
      accountStatus: "ACTIVE",
      mobileNumber: NEW_MOBILE,
    });
    expect(res.body.teacher.assignments).toEqual([
      expect.objectContaining({
        id: ASSIGNMENT_ID,
        subject: expect.objectContaining({ name: "Mathematics" }),
      }),
    ]);
    expect(JSON.stringify(res.body)).not.toMatch(/password|otp|refresh|jwt|secret|hash/i);
    expect(prisma.teacher.create).not.toHaveBeenCalled();
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.update).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.create).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.create).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.delete).not.toHaveBeenCalled();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: TEACHER_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("normalizes 10-digit Indian numbers before uniqueness and storage", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { mobileNumber: NEW_MOBILE } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: TEACHER_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("normalizes +91 numbers the same way", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "+919111111111" });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: TEACHER_USER },
      data: { mobileNumber: NEW_MOBILE, mobileVerified: false },
    });
  });

  it("returns 409 when the number already belongs to another account", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, userId: TEACHER_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === TEACHER_USER) return targetUser;
      if (where.mobileNumber === NEW_MOBILE) return { id: OTHER_USER, mobileNumber: NEW_MOBILE };
      return null;
    });
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("conflict");
    expect(res.body.error.message).toBe("This mobile number is already assigned");
    expect(JSON.stringify(res.body)).not.toContain(OTHER_USER);
  });

  it("returns 409 on a unique-constraint race", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, userId: TEACHER_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string; mobileNumber?: string } }) => {
      if (where.id === TEACHER_USER) return targetUser;
      return null;
    });
    prisma.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("This mobile number is already assigned");
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid mobile number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, userId: TEACHER_USER });
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "123" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_mobile");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("does not update when the number is unchanged", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, userId: TEACHER_USER });
    prisma.user.findUnique.mockResolvedValue(targetUser);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9876543210" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("unchanged");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("revokes only the teacher's refresh sessions", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: TEACHER_USER, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    const whereUserIds = prisma.refreshSession.updateMany.mock.calls.map(
      (c: [{ where: { userId: string } }]) => c[0].where.userId,
    );
    expect(whereUserIds).not.toContain(ADMIN_USER);
  });

  it("records MobileNumberChange history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.mobileNumberChange.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: ADMIN_USER,
        targetUserId: TEACHER_USER,
        previousLast4: "3210",
        newLast4: "1111",
        previousNumber: OLD_MOBILE,
        newNumber: NEW_MOBILE,
      }),
    });
  });

  it("writes teacher.mobile_number_changed without storing full numbers in audit metadata", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    mockSuccessfulLookups();
    await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111" });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: ADMIN_USER,
        action: "teacher.mobile_number_changed",
        entityType: "Teacher",
        entityId: TEACHER_ID,
        metadata: { fields: ["mobileNumber"] },
      }),
    });
    const meta = JSON.stringify(prisma.auditLog.create.mock.calls[0][0].data.metadata);
    expect(meta).not.toContain(OLD_MOBILE);
    expect(meta).not.toContain(NEW_MOBILE);
  });

  it("does not leave a partial change when the transaction fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue({ id: TEACHER_ID, userId: TEACHER_USER });
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: string } }) => {
      if (where.id === TEACHER_USER) return targetUser;
      return null;
    });
    prisma.$transaction.mockRejectedValue(new Error("db down"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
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
      .patch(`/api/v1/teachers/${TEACHER_ID}/mobile`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ mobileNumber: "9111111111", schoolId: SCHOOL_B });
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.auditLog.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
  });
});

describe("OTP after teacher mobile change", () => {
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
      id: TEACHER_USER,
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
