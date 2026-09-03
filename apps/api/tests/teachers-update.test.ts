import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  teacher: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  teacherAssignment: { update: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  user: { create: vi.fn(), update: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const TEACHER_ID = "55555555-5555-4555-8555-555555555555";
const TEACHER_USER = "66666666-6666-4666-8666-666666666666";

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

const teacherRow = {
  id: TEACHER_ID,
  fullName: "Priya Sharma",
  employeeNumber: "T-202",
  dateOfBirth: new Date("1988-04-12"),
  gender: "Female",
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: TEACHER_USER,
    mobileNumber: "+919876543210",
    status: "ACTIVE",
  },
  assignments: [],
};

function mockFoundTeacher() {
  prisma.teacher.findFirst.mockImplementation(
    async ({ where, include, select }: { where: Record<string, unknown>; include?: unknown; select?: unknown }) => {
      if (where.employeeNumber) return null;
      if (where.id === TEACHER_ID && where.schoolId === SCHOOL_A && where.deletedAt === null) {
        if (include) return teacherRow;
        if (select) {
          return {
            id: TEACHER_ID,
            fullName: teacherRow.fullName,
            employeeNumber: teacherRow.employeeNumber,
            dateOfBirth: teacherRow.dateOfBirth,
            gender: teacherRow.gender,
          };
        }
        return { id: TEACHER_ID };
      }
      return null;
    },
  );
}

describe("PATCH /api/v1/teachers/:teacherId", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockFoundTeacher();
    prisma.teacher.update.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).patch(`/api/v1/teachers/${TEACHER_ID}`).send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(403);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to edit profile fields in their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        fullName: "Priya S. Sharma",
        employeeNumber: "T-303",
        dateOfBirth: "1989-05-20",
        gender: "Other",
        mobileNumber: "+910000000000",
        schoolId: SCHOOL_B,
        userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        role: "ADMIN",
        status: "INACTIVE",
        mobileVerified: true,
      });
    expect(res.status).toBe(200);
    expect(prisma.teacher.update.mock.calls[0][0].data).toEqual({
      fullName: "Priya S. Sharma",
      employeeNumber: "T-303",
      dateOfBirth: new Date("1989-05-20T00:00:00.000Z"),
      gender: "Other",
    });
    expect(prisma.teacher.update.mock.calls[0][0].where).toEqual({ id: TEACHER_ID });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.teacher.create).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.create).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.update).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "teacher.updated",
          entityType: "Teacher",
          entityId: TEACHER_ID,
          metadata: { fields: ["fullName", "employeeNumber", "dateOfBirth", "gender"] },
        }),
      }),
    );
    const auditPayload = JSON.stringify(prisma.auditLog.create.mock.calls[0][0]);
    expect(auditPayload).not.toContain("9876543210");
    expect(auditPayload).not.toContain("+919876543210");
    expect(JSON.stringify(res.body)).not.toMatch(/password|otp|refresh|jwt|secret|hash/i);
  });

  it("does not write an audit entry when profile fields are unchanged", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        fullName: "Priya Sharma",
        employeeNumber: "T-202",
        dateOfBirth: "1988-04-12",
        gender: "Female",
      });
    expect(res.status).toBe(200);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("rejects a name that is too short without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "A" });
    expect(res.status).toBe(400);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("rejects an employee number that is too long without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ employeeNumber: "T".repeat(41) });
    expect(res.status).toBe(400);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("rejects an invalid date of birth without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ dateOfBirth: "not-a-date" });
    expect(res.status).toBe(400);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("rejects an invalid gender without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ gender: "Unknown" });
    expect(res.status).toBe(400);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(404);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("returns 404 for a teacher in another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "Priya Sharma", schoolId: SCHOOL_B });
    expect(res.status).toBe(404);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });

  it("returns 404 for a deleted teacher", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(404);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.deletedAt).toBe(null);
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .patch(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ fullName: "Priya Sharma" });
    expect(res.status).toBe(401);
    expect(prisma.teacher.update).not.toHaveBeenCalled();
  });
});
