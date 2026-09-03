import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  student: { findFirst: vi.fn() },
  enrollment: { findMany: vi.fn(), update: vi.fn(), create: vi.fn() },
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

const historyRows = [
  {
    status: "ACTIVE",
    startDate: new Date("2026-04-01T00:00:00.000Z"),
    endDate: null,
    createdAt: new Date("2026-04-01T00:00:00.000Z"),
    academicYear: { name: "2026-27", status: "ACTIVE" },
    class: { name: "Grade 10" },
    section: { name: "A" },
  },
  {
    status: "TRANSFERRED",
    startDate: new Date("2025-10-01T00:00:00.000Z"),
    endDate: new Date("2026-03-31T00:00:00.000Z"),
    createdAt: new Date("2025-10-01T00:00:00.000Z"),
    academicYear: { name: "2025-26", status: "CLOSED" },
    class: { name: "Grade 9" },
    section: { name: "B" },
  },
  {
    status: "COMPLETED",
    startDate: new Date("2025-04-01T00:00:00.000Z"),
    endDate: new Date("2025-09-30T00:00:00.000Z"),
    createdAt: new Date("2025-04-01T00:00:00.000Z"),
    academicYear: { name: "2025-26", status: "CLOSED" },
    class: { name: "Grade 9" },
    section: { name: "A" },
  },
];

describe("GET /api/v1/students/:studentId/enrollments", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, fullName: "Asha Rao" });
    prisma.enrollment.findMany.mockResolvedValue(historyRows);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get(`/api/v1/students/${STUDENT_ID}/enrollments`);
    expect(res.status).toBe(401);
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
  });

  it("allows ADMIN to retrieve enrollment history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments?schoolId=${SCHOOL_B}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.student).toEqual({ id: STUDENT_ID, fullName: "Asha Rao" });
    expect(res.body.enrollments).toHaveLength(3);
    expect(res.body.enrollments[0]).toEqual({
      academicYearName: "2026-27",
      academicYearStatus: "ACTIVE",
      className: "Grade 10",
      sectionName: "A",
      status: "ACTIVE",
      startDate: "2026-04-01",
      endDate: null,
      current: true,
    });
    expect(res.body.enrollments[0].classId).toBeUndefined();
    expect(res.body.enrollments[0].schoolId).toBeUndefined();
    expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
      id: STUDENT_ID,
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
    expect(prisma.enrollment.findMany.mock.calls[0][0].where).toEqual({
      studentId: STUDENT_ID,
      schoolId: SCHOOL_A,
    });
    expect(prisma.enrollment.findMany.mock.calls[0][0].orderBy).toEqual([
      { startDate: "desc" },
      { createdAt: "desc" },
    ]);
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("allows TEACHER consistent with student details", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(200);
    expect(res.body.enrollments).toHaveLength(3);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.student.findFirst).not.toHaveBeenCalled();
  });

  it("returns 404 when the student is not in this school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
    expect(prisma.enrollment.findMany).not.toHaveBeenCalled();
  });

  it("identifies the current enrollment and keeps transfer rows separate", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    const current = res.body.enrollments.filter((e: { current: boolean }) => e.current);
    expect(current).toHaveLength(1);
    expect(current[0].status).toBe("ACTIVE");
    expect(res.body.enrollments.map((e: { sectionName: string; status: string }) => `${e.sectionName}:${e.status}`)).toEqual([
      "A:ACTIVE",
      "B:TRANSFERRED",
      "A:COMPLETED",
    ]);
  });

  it("includes closed academic years and completed enrollments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.body.enrollments.some((e: { academicYearStatus: string }) => e.academicYearStatus === "CLOSED")).toBe(
      true,
    );
    expect(res.body.enrollments.some((e: { status: string }) => e.status === "COMPLETED")).toBe(true);
    const yearFilter = prisma.enrollment.findMany.mock.calls[0][0].where;
    expect(yearFilter.academicYear).toBeUndefined();
    expect(yearFilter.status).toBeUndefined();
  });

  it("returns an empty list when the student has no enrollments", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.enrollment.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.enrollments).toEqual([]);
  });
});
