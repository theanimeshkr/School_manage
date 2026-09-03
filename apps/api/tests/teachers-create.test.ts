import { Prisma, Role, UserStatus } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const tx = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), create: vi.fn() },
  teacher: { findFirst: vi.fn(), create: vi.fn() },
  schoolMembership: { create: vi.fn() },
  student: { create: vi.fn() },
  enrollment: { create: vi.fn() },
  otpChallenge: { create: vi.fn() },
  auditLog: { create: vi.fn() },
}));

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  auditLog: { create: vi.fn() },
  user: { create: vi.fn(), findUnique: vi.fn() },
  otpChallenge: { create: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const NEW_USER = "77777777-7777-4777-8777-777777777777";
const NEW_TEACHER = "88888888-8888-4888-8888-888888888888";
const EXISTING_USER = "99999999-9999-4999-8999-999999999999";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return signAccessToken({ sub: USER, sid: schoolId, mid: MID, role });
}

function membership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return {
    id: MID,
    userId: USER,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

const validBody = {
  fullName: "Priya Sharma",
  mobileNumber: "9876543210",
};

describe("POST /api/v1/teachers", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    prisma.auditLog.create.mockResolvedValue({});
    tx.auditLog.create.mockResolvedValue({});
    tx.user.findUnique.mockResolvedValue(null);
    tx.teacher.findFirst.mockResolvedValue(null);
    tx.user.create.mockResolvedValue({
      id: NEW_USER,
      mobileNumber: "+919876543210",
      mobileVerified: false,
      status: UserStatus.ACTIVE,
    });
    tx.schoolMembership.create.mockResolvedValue({});
    tx.teacher.create.mockResolvedValue({
      id: NEW_TEACHER,
      fullName: "Priya Sharma",
      employeeNumber: null,
      dateOfBirth: null,
      gender: null,
      createdAt: new Date("2026-08-19"),
    });
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post("/api/v1/teachers").send(validBody);
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send(validBody);
    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send(validBody);
    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("allows ADMIN to create a teacher in the authenticated school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(res.body.teacher).toMatchObject({
      id: NEW_TEACHER,
      userId: NEW_USER,
      fullName: "Priya Sharma",
      employeeNumber: null,
      mobileNumber: "+919876543210",
      accountStatus: "ACTIVE",
      dateOfBirth: null,
      gender: null,
      profileImageUrl: null,
    });
    expect(tx.teacher.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
    expect(tx.teacher.create.mock.calls[0][0].data.schoolId).not.toBe(SCHOOL_B);
    expect(tx.schoolMembership.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
  });

  it("normalizes 10-digit and +91 mobile numbers the same way", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "Priya Sharma", mobileNumber: "+919876543210" });
    expect(tx.user.create.mock.calls[0][0].data.mobileNumber).toBe("+919876543210");
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send(validBody);
    expect(res.status).toBe(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a name shorter than 2 characters", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, fullName: "A" });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a name longer than 120 characters", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, fullName: "A".repeat(121) });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid mobile number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, mobileNumber: "123" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_mobile");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("stores optional date of birth and gender", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.teacher.create.mockResolvedValue({
      id: NEW_TEACHER,
      fullName: "Priya Sharma",
      employeeNumber: null,
      dateOfBirth: new Date("1988-04-12T00:00:00.000Z"),
      gender: "Female",
      createdAt: new Date("2026-08-19"),
    });
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, dateOfBirth: "1988-04-12", gender: "Female" });
    expect(res.status).toBe(201);
    expect(res.body.teacher).toMatchObject({ dateOfBirth: "1988-04-12", gender: "Female" });
    expect(tx.teacher.create.mock.calls[0][0].data.dateOfBirth).toEqual(
      new Date("1988-04-12T00:00:00.000Z"),
    );
    expect(tx.teacher.create.mock.calls[0][0].data.gender).toBe("Female");
  });

  it("rejects an invalid date of birth without creating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, dateOfBirth: "not-a-date" });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects an invalid gender without creating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, gender: "Unknown" });
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects a duplicate mobile number and does not reuse the existing user", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.user.findUnique.mockResolvedValue({ id: EXISTING_USER, status: "ACTIVE" });
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("This mobile number is already assigned");
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.schoolMembership.create).not.toHaveBeenCalled();
    expect(tx.teacher.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("creates a User with mobileVerified=false and ACTIVE status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(tx.user.create.mock.calls[0][0].data).toEqual({
      mobileNumber: "+919876543210",
      mobileVerified: false,
      status: UserStatus.ACTIVE,
    });
  });

  it("creates a TEACHER membership and teacher profile", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(tx.schoolMembership.create).toHaveBeenCalledTimes(1);
    expect(tx.schoolMembership.create.mock.calls[0][0].data).toEqual({
      userId: NEW_USER,
      schoolId: SCHOOL_A,
      role: Role.TEACHER,
    });
    expect(tx.teacher.create.mock.calls[0][0].data).toMatchObject({
      schoolId: SCHOOL_A,
      userId: NEW_USER,
      fullName: "Priya Sharma",
    });
  });

  it("does not create a Student, enrollment, or OTP challenge", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(tx.student.create).not.toHaveBeenCalled();
    expect(tx.enrollment.create).not.toHaveBeenCalled();
    expect(tx.otpChallenge.create).not.toHaveBeenCalled();
    expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
  });

  it("ignores extra fields including alsoAdmin", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        ...validBody,
        alsoAdmin: true,
        password: "secret",
        role: "ADMIN",
      });
    expect(res.status).toBe(201);
    expect(tx.schoolMembership.create).toHaveBeenCalledTimes(1);
    expect(tx.schoolMembership.create.mock.calls[0][0].data.role).toBe(Role.TEACHER);
    expect(tx.teacher.create.mock.calls[0][0].data).not.toHaveProperty("password");
    expect(tx.user.create.mock.calls[0][0].data).not.toHaveProperty("passwordHash");
  });

  it("maps a unique-constraint race to 409 without exposing Prisma errors", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.$transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("conflict");
    expect(JSON.stringify(res.body)).not.toMatch(/P2002|Prisma|Unique constraint failed/i);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("rolls back when teacher profile create fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.teacher.create.mockRejectedValue(new Error("teacher failed"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(500);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("writes a teacher.created audit event without the mobile number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: USER,
        action: "teacher.created",
        entityType: "Teacher",
        entityId: NEW_TEACHER,
        metadata: { fields: ["fullName", "mobileNumber"] },
      }),
    });
    expect(JSON.stringify(tx.auditLog.create.mock.calls[0][0])).not.toContain("9876543210");
    expect(JSON.stringify(tx.auditLog.create.mock.calls[0][0])).not.toContain("+919876543210");
  });

  it("does not return authentication secrets", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(201);
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/password|otp|refresh|jwt|secret|hash/i);
    expect(res.body.teacher).not.toHaveProperty("passwordHash");
    expect(res.body.teacher).not.toHaveProperty("otpCode");
  });
});
