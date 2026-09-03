import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  teacher: { findMany: vi.fn() },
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
  user: {
    id: TEACHER_USER,
    mobileNumber: "+919876543210",
    status: "ACTIVE",
  },
  _count: { assignments: 2 },
};

describe("GET /api/v1/teachers", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.teacher.findMany.mockResolvedValue([teacherRow]);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).get("/api/v1/teachers");
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacher.findMany).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
    expect(prisma.teacher.findMany).not.toHaveBeenCalled();
  });

  it("allows ADMIN and scopes the query to the membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.teachers).toHaveLength(1);
    expect(res.body.teachers[0]).toEqual({
      id: TEACHER_ID,
      userId: TEACHER_USER,
      fullName: "Amit Kumar",
      employeeNumber: "T-101",
      mobileNumber: "+919876543210",
      accountStatus: "ACTIVE",
      assignmentCount: 2,
    });
    expect(res.body.nextCursor).toBeNull();
    expect(JSON.stringify(res.body)).not.toMatch(/otp|password|refresh|tokenHash|codeHash|pepper/i);
    expect(prisma.teacher.findMany.mock.calls[0][0].where).toMatchObject({
      schoolId: SCHOOL_A,
      deletedAt: null,
    });
    expect(prisma.teacher.findMany.mock.calls[0][0].where.schoolId).not.toBe(SCHOOL_B);
    expect(prisma.teacher.findMany.mock.calls[0][0].orderBy).toEqual([
      { fullName: "asc" },
      { id: "asc" },
    ]);
    expect(prisma.teacher.findMany.mock.calls[0][0].take).toBe(31);
  });

  it("rejects a JWT whose school does not match the membership", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.teacher.findMany).not.toHaveBeenCalled();
  });

  it("searches by name, employee number, and mobile digits", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ q: "9876543210" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    const where = prisma.teacher.findMany.mock.calls[0][0].where;
    expect(where.schoolId).toBe(SCHOOL_A);
    expect(where.OR).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fullName: expect.anything() }),
        expect.objectContaining({ employeeNumber: expect.anything() }),
        expect.objectContaining({ user: { mobileNumber: { contains: "9876543210" } } }),
        expect.objectContaining({ user: { mobileNumber: { contains: "+919876543210" } } }),
      ]),
    );
  });

  it("filters ACTIVE accounts using User.status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ status: "ACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(prisma.teacher.findMany.mock.calls[0][0].where.user.status).toBe("ACTIVE");
  });

  it("filters INACTIVE accounts using User.status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ status: "INACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(prisma.teacher.findMany.mock.calls[0][0].where.user.status).toBe("INACTIVE");
  });

  it("does not apply a status filter when listing all", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(prisma.teacher.findMany.mock.calls[0][0].where.user).toBeUndefined();
  });

  it("applies cursor pagination with page size 30", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const cursor = "77777777-7777-4777-8777-777777777777";
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ cursor, take: 30 })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(prisma.teacher.findMany.mock.calls[0][0].take).toBe(31);
    expect(prisma.teacher.findMany.mock.calls[0][0].cursor).toEqual({ id: cursor });
    expect(prisma.teacher.findMany.mock.calls[0][0].skip).toBe(1);
  });

  it("returns nextCursor when more than one page exists", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const page = Array.from({ length: 31 }, (_, i) => ({
      ...teacherRow,
      id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`,
      fullName: `Teacher ${String(i).padStart(2, "0")}`,
    }));
    prisma.teacher.findMany.mockResolvedValue(page);
    const res = await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.teachers).toHaveLength(30);
    expect(res.body.nextCursor).toBe(page[29].id);
  });

  it("returns an empty list", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.teacher.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get("/api/v1/teachers")
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.teachers).toEqual([]);
    expect(res.body.nextCursor).toBeNull();
  });

  it("returns 400 for invalid query parameters", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/teachers")
      .query({ status: "DELETED", cursor: "not-a-uuid", take: 99 })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
    expect(prisma.teacher.findMany).not.toHaveBeenCalled();
  });
});
