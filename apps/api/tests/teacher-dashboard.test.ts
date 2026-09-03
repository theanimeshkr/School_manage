import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  teacher: { findFirst: vi.fn(), findMany: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  teacherAssignment: { findMany: vi.fn(), findFirst: vi.fn() },
  user: { findUnique: vi.fn() },
  refreshSession: { findMany: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const OTHER_USER = "77777777-7777-4777-8777-777777777777";
const MID = "44444444-4444-4444-4444-444444444444";
const TEACHER_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_TEACHER = "88888888-8888-4888-8888-888888888888";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const YEAR_CLOSED = "aaaa2222-2222-4222-8222-222222222222";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A, sub = USER) {
  return signAccessToken({ sub, sid: schoolId, mid: MID, role });
}

function membership(
  role: "ADMIN" | "TEACHER" | "STUDENT",
  schoolId = SCHOOL_A,
  userStatus = "ACTIVE",
) {
  return {
    id: MID,
    userId: USER,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: userStatus },
  };
}

const assignmentRows = [
  {
    subjectId: "sub-math",
    sectionId: "sec-10a",
    subject: { name: "Mathematics" },
    section: { name: "A", class: { name: "10" } },
  },
  {
    subjectId: "sub-math",
    sectionId: "sec-10b",
    subject: { name: "Mathematics" },
    section: { name: "B", class: { name: "10" } },
  },
  {
    subjectId: "sub-phy",
    sectionId: "sec-12a",
    subject: { name: "Physics" },
    section: { name: "A", class: { name: "12" } },
  },
];

describe("GET /api/v1/teacher/dashboard", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.teacher.findFirst.mockResolvedValue({
      id: TEACHER_ID,
      fullName: "Amit Kumar",
      user: { status: "ACTIVE" },
    });
    prisma.academicYear.findFirst.mockResolvedValue({
      id: YEAR_A,
      name: "2026-27",
      status: "ACTIVE",
    });
    prisma.teacherAssignment.findMany.mockResolvedValue(assignmentRows);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/v1/teacher/dashboard");
    expect(res.status).toBe(401);
    expect(prisma.teacher.findFirst).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacherAssignment.findMany).not.toHaveBeenCalled();
  });

  it("forbids ADMIN", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacherAssignment.findMany).not.toHaveBeenCalled();
  });

  it("allows an authenticated teacher and derives identity from membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .query({ teacherId: OTHER_TEACHER, schoolId: SCHOOL_B, userId: OTHER_USER })
      .set("Authorization", `Bearer ${token("TEACHER")}`);

    expect(res.status).toBe(200);
    expect(res.body.dashboard).toEqual({
      teacher: { fullName: "Amit Kumar", status: "ACTIVE" },
      academicYear: { name: "2026-27", status: "ACTIVE" },
      assignments: [
        { subject: { name: "Mathematics" }, class: { name: "10" }, section: { name: "A" } },
        { subject: { name: "Mathematics" }, class: { name: "10" }, section: { name: "B" } },
        { subject: { name: "Physics" }, class: { name: "12" }, section: { name: "A" } },
      ],
      summary: { subjects: 2, sections: 3 },
    });
    expect(prisma.teacher.findFirst.mock.calls[0][0].where).toEqual({
      userId: USER,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.userId).not.toBe(OTHER_USER);
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where).toEqual({
      schoolId: SCHOOL_A,
      teacherId: TEACHER_ID,
      academicYearId: YEAR_A,
    });
    expect(prisma.teacher.findMany).not.toHaveBeenCalled();
  });

  it("does not let a teacher load another teacher's dashboard", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .query({ teacherId: OTHER_TEACHER })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    expect(res.body.dashboard.teacher.fullName).toBe("Amit Kumar");
    expect(prisma.teacher.findFirst.mock.calls.at(-1)?.[0].where.userId).toBe(USER);
    expect(prisma.teacherAssignment.findMany.mock.calls.at(-1)?.[0].where.teacherId).toBe(
      TEACHER_ID,
    );
    expect(prisma.teacherAssignment.findMany.mock.calls.at(-1)?.[0].where.teacherId).not.toBe(
      OTHER_TEACHER,
    );
  });

  it("scopes queries to the authenticated teacher's school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    await request(app)
      .get("/api/v1/teacher/dashboard")
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(prisma.teacher.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where).toEqual({
      schoolId: SCHOOL_A,
      status: "ACTIVE",
    });
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where.schoolId).not.toBe(SCHOOL_B);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.teacherAssignment.findMany).not.toHaveBeenCalled();
  });

  it("loads only the current ACTIVE academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where.status).toBe("ACTIVE");
    expect(prisma.academicYear.findFirst.mock.calls[0][0].orderBy).toBeUndefined();
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where.academicYearId).toBe(YEAR_A);
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where.academicYearId).not.toBe(
      YEAR_CLOSED,
    );
  });

  it("does not include closed-year assignments in the current summary", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.academicYear.findFirst.mockResolvedValue({
      id: YEAR_A,
      name: "2026-27",
      status: "ACTIVE",
    });
    prisma.teacherAssignment.findMany.mockResolvedValue([assignmentRows[0]]);
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    expect(res.body.dashboard.academicYear.status).toBe("ACTIVE");
    expect(prisma.teacherAssignment.findMany.mock.calls[0][0].where.academicYearId).toBe(YEAR_A);
  });

  it("returns a valid empty dashboard when the teacher has no current assignments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    prisma.teacherAssignment.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    expect(res.body.dashboard.assignments).toEqual([]);
    expect(res.body.dashboard.summary).toEqual({ subjects: 0, sections: 0 });
    expect(res.body.dashboard.teacher.fullName).toBe("Amit Kumar");
  });

  it("rejects an inactive teacher through normal authentication", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER", SCHOOL_A, "INACTIVE"));
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(401);
    expect(prisma.teacherAssignment.findMany).not.toHaveBeenCalled();
  });

  it("does not return sensitive user, password, OTP, or refresh-session data", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue({
      ...membership("TEACHER"),
      user: {
        status: "ACTIVE",
        passwordHash: "secret-hash",
        mobileNumber: "+919876543210",
        otpCode: "123456",
        refreshToken: "refresh-secret",
      },
    });
    const res = await request(app)
      .get("/api/v1/teacher/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/password|otp|refresh|jwt|secret|hash|mobileNumber|codeHash|tokenHash/i);
    expect(res.body.dashboard.teacher).toEqual({ fullName: "Amit Kumar", status: "ACTIVE" });
    expect(prisma.refreshSession.findMany).not.toHaveBeenCalled();
    expect(prisma.teacher.findFirst.mock.calls[0][0].select).toEqual({
      id: true,
      fullName: true,
      user: { select: { status: true } },
    });
  });
});
