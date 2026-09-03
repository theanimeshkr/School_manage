import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  student: { findFirst: vi.fn() },
  fileObject: { findFirst: vi.fn() },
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

const studentRow = {
  id: STUDENT_ID,
  fullName: "Asha Rao",
  admissionNumber: "A-101",
  dateOfBirth: new Date("2010-01-15"),
  gender: "F",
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

describe("GET /api/v1/students/:studentId", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.student.findFirst.mockResolvedValue(studentRow);
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get(`/api/v1/students/${STUDENT_ID}`);
    expect(res.status).toBe(401);
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.student.findFirst).not.toHaveBeenCalled();
  });

  it("allows ADMIN to retrieve a student from their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.student).toMatchObject({
      fullName: "Asha Rao",
      admissionNumber: "A-101",
      mobileNumber: "+919876543210",
      accountStatus: "ACTIVE",
      gender: "F",
      currentEnrollment: {
        status: "ACTIVE",
        academicYearName: "2026-27",
        className: "Grade 10",
        sectionName: "A",
      },
    });
    expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
      id: STUDENT_ID,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
  });

  it("allows TEACHER consistent with list permission", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.student.findFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when the student is not in this school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });
});
