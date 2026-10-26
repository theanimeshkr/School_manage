import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  exam: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  examPaper: { create: vi.fn(), findFirst: vi.fn() },
  subject: { findFirst: vi.fn() },
  class: { findFirst: vi.fn() },
  section: { findFirst: vi.fn() },
  gradingScheme: { findFirst: vi.fn() },
  mark: { upsert: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-4111-8111-111111111111";
const SCHOOL_B = "22222222-2222-4222-8222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const MID = "44444444-4444-4444-8444-444444444444";
const YEAR = "55555555-5555-4555-8555-555555555555";
const EXAM = "66666666-6666-4666-8666-666666666666";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return signAccessToken({ sub: USER, sid: schoolId, mid: MID, role });
}

function membership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return { id: MID, userId: USER, schoolId, role, status: "ACTIVE", user: { status: "ACTIVE" } };
}

describe("exams", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("creates an exam only for an academic year in the admin school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const missing = await request(app)
      .post("/api/v1/exams")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ academicYearId: YEAR, name: "Unit Test" });
    expect(missing.status).toBe(404);
    expect(prisma.exam.create).not.toHaveBeenCalled();

    prisma.academicYear.findFirst.mockResolvedValue({ id: YEAR, schoolId: SCHOOL_A });
    prisma.exam.create.mockResolvedValue({ id: EXAM, schoolId: SCHOOL_A, name: "Unit Test" });
    const created = await request(app)
      .post("/api/v1/exams")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ academicYearId: YEAR, name: "Unit Test", schoolId: SCHOOL_B });
    expect(created.status).toBe(201);
    expect(prisma.exam.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ schoolId: SCHOOL_A, academicYearId: YEAR }),
      }),
    );
  });

  it("does not change the status of another school's exam", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    prisma.exam.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/exams/${EXAM}/status`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_A)}`)
      .send({ status: "PUBLISHED" });
    expect(res.status).toBe(404);
    expect(prisma.exam.update).not.toHaveBeenCalled();
    expect(prisma.exam.findFirst).toHaveBeenCalledWith({
      where: { id: EXAM, schoolId: SCHOOL_A },
    });
  });

  it("shows students only published or locked exams in their school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    prisma.exam.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get("/api/v1/exams")
      .set("Authorization", `Bearer ${token("STUDENT")}`);
    expect(res.status).toBe(200);
    expect(prisma.exam.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { schoolId: SCHOOL_A, status: { in: ["PUBLISHED", "LOCKED"] } },
      }),
    );
  });
});
