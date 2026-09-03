import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  student: { findFirst: vi.fn(), update: vi.fn() },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  enrollment: { update: vi.fn(), updateMany: vi.fn() },
  user: { update: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const STUDENT_ID = "55555555-5555-4555-8555-555555555555";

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

const detailRow = {
  id: STUDENT_ID,
  fullName: "Asha Kumar",
  admissionNumber: "A-101",
  dateOfBirth: new Date("2010-01-15"),
  gender: "Female",
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: "66666666-6666-4666-8666-666666666666",
    mobileNumber: "+919876543210",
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

describe("PATCH /api/v1/students/:studentId", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.student.findFirst
      .mockResolvedValueOnce({ id: STUDENT_ID })
      .mockResolvedValueOnce(detailRow);
    prisma.student.update.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).patch(`/api/v1/students/${STUDENT_ID}`).send({ fullName: "Asha Kumar" });
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ fullName: "Asha Kumar" });
    expect(res.status).toBe(403);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ fullName: "Asha Kumar" });
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to edit profile fields in their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        fullName: "Asha Kumar",
        dateOfBirth: "2010-01-15",
        gender: "Female",
        mobileNumber: "+910000000000",
        admissionNumber: "HACK",
        schoolId: SCHOOL_B,
      });
    expect(res.status).toBe(200);
    expect(res.body.student.fullName).toBe("Asha Kumar");
    expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
      id: STUDENT_ID,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
    expect(prisma.student.update.mock.calls[0][0].data).toEqual({
      fullName: "Asha Kumar",
      dateOfBirth: new Date("2010-01-15T00:00:00.000Z"),
      gender: "Female",
    });
    expect(prisma.student.update.mock.calls[0][0].data.admissionNumber).toBeUndefined();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: "student.update",
          entityId: STUDENT_ID,
          metadata: { fields: ["fullName", "dateOfBirth", "gender"] },
        }),
      }),
    );
  });

  it("rejects a name that is too short without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "A" });
    expect(res.status).toBe(400);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it("rejects an invalid date of birth without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ dateOfBirth: "not-a-date" });
    expect(res.status).toBe(400);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it("rejects an invalid gender without updating", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ gender: "Unknown" });
    expect(res.status).toBe(400);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown student", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockReset();
    prisma.student.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ fullName: "Asha Kumar" });
    expect(res.status).toBe(404);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .patch(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send({ fullName: "Asha Kumar" });
    expect(res.status).toBe(401);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });
});
