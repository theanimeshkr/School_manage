import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  student: { findMany: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";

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
  id: "55555555-5555-5555-5555-555555555555",
  fullName: "Asha Rao",
  admissionNumber: "A-101",
  user: {
    id: "66666666-6666-6666-6666-666666666666",
    mobileNumber: "+919876543210",
    status: "ACTIVE",
  },
  enrollments: [
    {
      class: { id: "c1", name: "Grade 10" },
      section: { id: "s1", name: "A" },
    },
  ],
};

describe("GET /api/v1/students", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.student.findMany.mockResolvedValue([studentRow]);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/v1/students");
    expect(res.status).toBe(401);
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.student.findMany).not.toHaveBeenCalled();
  });

  it("allows ADMIN and scopes the query to the membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.students).toHaveLength(1);
    expect(res.body.students[0]).toMatchObject({
      fullName: "Asha Rao",
      admissionNumber: "A-101",
      mobileNumber: "+919876543210",
      className: "Grade 10",
      sectionName: "A",
      accountStatus: "ACTIVE",
    });
    expect(res.body.nextCursor).toBeNull();
    expect(prisma.student.findMany.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
  });

  it("allows TEACHER to list (existing list permission)", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.student.findMany).not.toHaveBeenCalled();
  });

  it("passes search, class, section, and status filters to the query", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const classId = "c1111111-1111-4111-8111-111111111111";
    const sectionId = "d1111111-1111-4111-8111-111111111111";
    const res = await request(app)
      .get("/api/v1/students")
      .query({ q: "Asha", classId, sectionId, status: "ACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    const where = prisma.student.findMany.mock.calls[0][0].where;
    expect(where.schoolId).toBe(SCHOOL_A);
    expect(where.OR).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fullName: expect.anything() }),
        expect.objectContaining({ admissionNumber: expect.anything() }),
      ]),
    );
    expect(where.enrollments.some.classId).toBe(classId);
    expect(where.enrollments.some.sectionId).toBe(sectionId);
    expect(where.user.status).toBe("ACTIVE");
  });
});
