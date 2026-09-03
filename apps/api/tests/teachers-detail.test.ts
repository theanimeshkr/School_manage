import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  teacher: { findFirst: vi.fn() },
  fileObject: { findFirst: vi.fn() },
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
  fullName: "Amit Kumar",
  employeeNumber: "T-101",
  dateOfBirth: new Date("1988-04-12"),
  gender: "Male",
  profileFileId: null,
  createdAt: new Date("2026-04-01"),
  user: {
    id: TEACHER_USER,
    mobileNumber: "+919876543210",
    status: "ACTIVE",
  },
  assignments: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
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

describe("GET /api/v1/teachers/:teacherId", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.teacher.findFirst.mockResolvedValue(teacherRow);
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get(`/api/v1/teachers/${TEACHER_ID}`);
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacher.findFirst).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to retrieve a teacher from their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}`)
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.teacher).toEqual({
      id: TEACHER_ID,
      userId: TEACHER_USER,
      fullName: "Amit Kumar",
      employeeNumber: "T-101",
      mobileNumber: "+919876543210",
      accountStatus: "ACTIVE",
      dateOfBirth: "1988-04-12",
      gender: "Male",
      profileImageUrl: null,
      createdAt: teacherRow.createdAt.toISOString(),
      assignments: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          academicYear: { id: "y1", name: "2026-27", status: "ACTIVE" },
          subject: { id: "sub1", name: "Mathematics", code: "MATH" },
          class: { id: "c1", name: "Grade 10" },
          section: { id: "s1", name: "A" },
        },
      ],
    });
    expect(res.body.teacher.currentEnrollment).toBeUndefined();
    expect(res.body.teacher.admissionNumber).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(/otp|password|refresh|tokenHash|codeHash|pepper/i);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where).toEqual({
      id: TEACHER_ID,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.teacher.findFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when the teacher is not in this school or is deleted", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/teachers/${TEACHER_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
  });
});
