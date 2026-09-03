import { Prisma } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";
import { utcDateOnly } from "../src/lib/dates.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), update: vi.fn() },
  academicYear: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  enrollment: { update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  teacherAssignment: { update: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() },
  attendanceRecord: { updateMany: vi.fn(), deleteMany: vi.fn() },
  exam: { updateMany: vi.fn(), deleteMany: vi.fn() },
  student: { update: vi.fn() },
  teacher: { update: vi.fn() },
  user: { update: vi.fn() },
  auditLog: { create: vi.fn() },
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const YEAR_B = "bbbb1111-1111-4111-8111-111111111111";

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

function yearRow(overrides: Record<string, unknown> = {}) {
  return {
    id: YEAR_A,
    schoolId: SCHOOL_A,
    name: "2026-27",
    startDate: utcDateOnly("2026-04-01"),
    endDate: utcDateOnly("2027-03-31"),
    status: "PLANNING",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    ...overrides,
  };
}

const mappedA = {
  id: YEAR_A,
  name: "2026-27",
  startDate: "2026-04-01",
  endDate: "2027-03-31",
  status: "PLANNING",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("academic year management", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return (arg as (tx: typeof prisma) => unknown)(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.$queryRaw.mockResolvedValue([{ id: SCHOOL_A }]);
    prisma.auditLog.create.mockResolvedValue({});
    prisma.academicYear.findFirst.mockResolvedValue(null);
    prisma.academicYear.findMany.mockResolvedValue([yearRow()]);
    prisma.academicYear.create.mockResolvedValue(yearRow());
    prisma.academicYear.update.mockResolvedValue(yearRow({ status: "ACTIVE" }));
  });

  it("allows ADMIN to list years for their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .get("/api/v1/academic-years")
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.academicYears).toEqual([mappedA]);
    expect(prisma.academicYear.findMany.mock.calls[0][0].where).toEqual({ schoolId: SCHOOL_A });
    expect(prisma.academicYear.findMany.mock.calls[0][0].orderBy).toEqual({ startDate: "desc" });
    expect(JSON.stringify(res.body)).not.toMatch(/password|otp|refresh|hash|schoolId/i);
  });

  it("forbids TEACHER from managing years", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const list = await request(app)
      .get("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    const create = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send({ name: "2027-28", startDate: "2027-04-01", endDate: "2028-03-31" });
    expect(list.status).toBe(403);
    expect(create.status).toBe(403);
    expect(prisma.academicYear.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT from managing years", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send({ name: "2027-28", startDate: "2027-04-01", endDate: "2028-03-31" });
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to create a PLANNING year from membership school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        name: "  2026-27  ",
        startDate: "2026-04-01",
        endDate: "2027-03-31",
        schoolId: SCHOOL_B,
        status: "ACTIVE",
      });
    expect(res.status).toBe(201);
    expect(res.body.academicYear).toEqual(mappedA);
    expect(prisma.academicYear.create.mock.calls[0][0].data).toEqual({
      schoolId: SCHOOL_A,
      name: "2026-27",
      startDate: utcDateOnly("2026-04-01"),
      endDate: utcDateOnly("2027-03-31"),
      status: "PLANNING",
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "academic_year.created" }),
      }),
    );
    expect(prisma.student.update).not.toHaveBeenCalled();
    expect(prisma.teacher.update).not.toHaveBeenCalled();
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
  });

  it("returns 409 for a duplicate name", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "6.0.0",
      }),
    );
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("conflict");
  });

  it("rejects an invalid date", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2026-27", startDate: "01-04-2026", endDate: "2027-03-31" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_date");
    expect(prisma.academicYear.create).not.toHaveBeenCalled();
  });

  it("rejects an end date before the start date", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2026-27", startDate: "2027-03-31", endDate: "2026-04-01" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation_error");
  });

  it("rejects overlapping years", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ id: YEAR_B }));
    const res = await request(app)
      .post("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2027-28", startDate: "2027-04-01", endDate: "2028-03-31" });
    expect(res.status).toBe(409);
    expect(prisma.academicYear.create).not.toHaveBeenCalled();
  });

  it("activates a PLANNING year when none is ACTIVE", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst
      .mockResolvedValueOnce(yearRow())
      .mockResolvedValueOnce(null);
    prisma.academicYear.update.mockResolvedValue(yearRow({ status: "ACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(200);
    expect(res.body.academicYear.status).toBe("ACTIVE");
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.$queryRaw).toHaveBeenCalled();
    const sql = prisma.$queryRaw.mock.calls[0][0] as { strings?: string[] };
    expect((sql.strings ?? []).join(" ")).toMatch(/FOR UPDATE/i);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "academic_year.activated" }),
      }),
    );
  });

  it("rejects activating a second ACTIVE year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst
      .mockResolvedValueOnce(yearRow({ id: YEAR_B, name: "2027-28" }))
      .mockResolvedValueOnce(yearRow({ status: "ACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_B}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe("This school already has an active academic year");
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
    expect(prisma.academicYear.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: "PLANNING" }) }),
    );
  });

  it("uses a transaction and school row lock so a second activation is rejected", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst
      .mockResolvedValueOnce(yearRow())
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(yearRow({ id: YEAR_B, name: "2027-28" }))
      .mockResolvedValueOnce(yearRow({ status: "ACTIVE" }));
    prisma.academicYear.update.mockResolvedValue(yearRow({ status: "ACTIVE" }));

    const first = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    const second = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_B}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });

    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.academicYear.update.mock.calls).toHaveLength(1);
  });

  it("closes an ACTIVE year without touching historical records", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "ACTIVE" }));
    prisma.academicYear.update.mockResolvedValue(yearRow({ status: "CLOSED" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "CLOSED" });
    expect(res.status).toBe(200);
    expect(res.body.academicYear.status).toBe("CLOSED");
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "academic_year.closed" }),
      }),
    );
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.enrollment.updateMany).not.toHaveBeenCalled();
    expect(prisma.enrollment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.updateMany).not.toHaveBeenCalled();
    expect(prisma.teacherAssignment.deleteMany).not.toHaveBeenCalled();
    expect(prisma.attendanceRecord.deleteMany).not.toHaveBeenCalled();
    expect(prisma.exam.deleteMany).not.toHaveBeenCalled();
    expect(prisma.academicYear.delete).not.toHaveBeenCalled();
  });

  it("rejects CLOSED → ACTIVE", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "CLOSED" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_transition");
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });

  it("rejects CLOSED → PLANNING through the status endpoint", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "PLANNING" });
    expect(res.status).toBe(400);
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });

  it("rejects ACTIVE → PLANNING", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "PLANNING" });
    expect(res.status).toBe(400);
  });

  it("returns 404 for an unknown year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(404);
  });

  it("does not let an admin modify a year from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Hacked" });
    expect(res.status).toBe(404);
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where).toEqual({
      id: YEAR_A,
      schoolId: SCHOOL_A,
    });
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });

  it("ignores status on the profile PATCH", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow());
    prisma.academicYear.update.mockResolvedValue(yearRow({ name: "2026/27" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2026/27", status: "ACTIVE", schoolId: SCHOOL_B });
    expect(res.status).toBe(200);
    expect(prisma.academicYear.update.mock.calls[0][0].data.status).toBeUndefined();
    expect(prisma.academicYear.update.mock.calls[0][0].data.schoolId).toBeUndefined();
    expect(res.body.academicYear.status).toBe("PLANNING");
  });

  it("allows editing name and dates of a PLANNING year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst
      .mockResolvedValueOnce(yearRow())
      .mockResolvedValueOnce(null);
    prisma.academicYear.update.mockResolvedValue(
      yearRow({ name: "2026/27", startDate: utcDateOnly("2026-04-15") }),
    );
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "2026/27", startDate: "2026-04-15", endDate: "2027-03-31" });
    expect(res.status).toBe(200);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "academic_year.update" }),
      }),
    );
  });

  it("rejects date edits on an ACTIVE year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "ACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ startDate: "2026-05-01", endDate: "2027-03-31" });
    expect(res.status).toBe(400);
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });

  it("rejects edits to a CLOSED year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "CLOSED" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ name: "Old year" });
    expect(res.status).toBe(400);
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });

  it("does not expose a delete endpoint", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .delete(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
    expect(prisma.academicYear.delete).not.toHaveBeenCalled();
  });

  it("filters academic years by status", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    await request(app)
      .get("/api/v1/academic-years")
      .query({ status: "ACTIVE" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(prisma.academicYear.findMany.mock.calls[0][0].where).toEqual({
      schoolId: SCHOOL_A,
      status: "ACTIVE",
    });

    await request(app)
      .get("/api/v1/academic-years")
      .query({ status: "ALL" })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(prisma.academicYear.findMany.mock.calls[1][0].where.status).toBeUndefined();
  });

  it("allows ADMIN to view same-school year details", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow());
    const res = await request(app)
      .get(`/api/v1/academic-years/${YEAR_A}`)
      .query({ schoolId: SCHOOL_B })
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.academicYear).toEqual(mappedA);
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where).toEqual({
      id: YEAR_A,
      schoolId: SCHOOL_A,
    });
  });

  it("returns 404 for a year in another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .get(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(404);
  });

  it("forbids TEACHER from viewing year details", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .get(`/api/v1/academic-years/${YEAR_A}`)
      .set("Authorization", `Bearer ${token("TEACHER")}`);
    expect(res.status).toBe(403);
  });

  it("forbids STUDENT from listing years", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .get("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(403);
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .get("/api/v1/academic-years")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`);
    expect(res.status).toBe(401);
    expect(prisma.academicYear.findMany).not.toHaveBeenCalled();
  });

  it("is idempotent when activating an already ACTIVE year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "ACTIVE" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "ACTIVE" });
    expect(res.status).toBe(200);
    expect(res.body.academicYear.status).toBe("ACTIVE");
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("is idempotent when closing an already CLOSED year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "CLOSED" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "CLOSED" });
    expect(res.status).toBe(200);
    expect(res.body.academicYear.status).toBe("CLOSED");
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("rejects closing a PLANNING year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(yearRow({ status: "PLANNING" }));
    const res = await request(app)
      .patch(`/api/v1/academic-years/${YEAR_A}/status`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ status: "CLOSED" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_transition");
    expect(prisma.academicYear.update).not.toHaveBeenCalled();
  });
});
