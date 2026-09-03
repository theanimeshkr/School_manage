import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { calendarDateInTimeZone } from "../src/lib/dates.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  school: { findUniqueOrThrow: vi.fn() },
  student: { count: vi.fn() },
  teacher: { count: vi.fn() },
  class: { count: vi.fn() },
  enrollment: { count: vi.fn() },
  attendanceRecord: { groupBy: vi.fn() },
  leaveRequest: { count: vi.fn() },
  notice: { findMany: vi.fn() },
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

function activeMembership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return {
    id: MID,
    userId: USER,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

describe("GET /api/v1/admin/dashboard", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.school.findUniqueOrThrow.mockResolvedValue({
      id: SCHOOL_A,
      name: "Demo School",
      code: "demo",
      timezone: "Asia/Kolkata",
    });
    prisma.student.count.mockResolvedValue(12);
    prisma.teacher.count.mockResolvedValue(4);
    prisma.class.count.mockResolvedValue(3);
    prisma.enrollment.count.mockResolvedValue(10);
    prisma.attendanceRecord.groupBy.mockResolvedValue([
      { status: "PRESENT", _count: { _all: 7 } },
      { status: "ABSENT", _count: { _all: 1 } },
    ]);
    prisma.leaveRequest.count.mockResolvedValue(2);
    prisma.notice.findMany.mockResolvedValue([
      {
        id: "n1",
        title: "Holiday",
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdAt: new Date(),
      },
    ]);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/v1/admin/dashboard");
    expect(res.status).toBe(401);
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(activeMembership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.student.count).not.toHaveBeenCalled();
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(activeMembership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.student.count).not.toHaveBeenCalled();
  });

  it("allows ADMIN and scopes queries to the membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(activeMembership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${token("ADMIN")}`);

    expect(res.status).toBe(200);
    expect(res.body.dashboard.totals).toEqual({
      students: 12,
      teachers: 4,
      activeClasses: 3,
    });
    expect(res.body.dashboard.attendanceToday.marked).toBe(8);
    expect(res.body.dashboard.attendanceToday.unmarked).toBe(2);
    expect(res.body.dashboard.pendingLeaveCount).toBe(2);
    expect(res.body.dashboard.recentNotices).toHaveLength(1);
    expect(prisma.student.count).toHaveBeenCalledWith({
      where: { schoolId: SCHOOL_A, deletedAt: null },
    });
    expect(prisma.student.count.mock.calls[0][0].where.schoolId).not.toBe(SCHOOL_B);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(activeMembership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.student.count).not.toHaveBeenCalled();
  });
});

describe("calendarDateInTimeZone", () => {
  it("formats a Kolkata calendar date", () => {
    const date = calendarDateInTimeZone(
      "Asia/Kolkata",
      new Date("2026-08-19T18:30:00.000Z"),
    );
    expect(date).toBe("2026-08-20");
  });
});
