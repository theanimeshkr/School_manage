import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const tx = vi.hoisted(() => ({
  school: { findUnique: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  class: { findFirst: vi.fn() },
  section: { findFirst: vi.fn() },
  user: { findUnique: vi.fn(), create: vi.fn() },
  student: { findFirst: vi.fn(), create: vi.fn() },
  schoolMembership: { create: vi.fn() },
  enrollment: { create: vi.fn() },
}));

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn() },
  $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  auditLog: { create: vi.fn() },
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const YEAR_A = "aaaa1111-1111-4111-8111-111111111111";
const YEAR_B = "bbbb1111-1111-4111-8111-111111111111";
const CLASS_A = "cccc1111-1111-4111-8111-111111111111";
const CLASS_B = "dddd1111-1111-4111-8111-111111111111";
const SECTION_A = "eeee1111-1111-4111-8111-111111111111";
const SECTION_OTHER = "ffff1111-1111-4111-8111-111111111111";
const NEW_USER = "77777777-7777-4777-8777-777777777777";
const NEW_STUDENT = "88888888-8888-4888-8888-888888888888";
const NEW_ENROLL = "99999999-9999-4999-8999-999999999999";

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

const validBody = {
  fullName: "Asha Rao",
  admissionNumber: "A-101",
  mobileNumber: "9876543210",
  academicYearId: YEAR_A,
  classId: CLASS_A,
  sectionId: SECTION_A,
};

describe("POST /api/v1/students", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    prisma.auditLog.create.mockResolvedValue({});
    tx.school.findUnique.mockResolvedValue({
      id: SCHOOL_A,
      timezone: "Asia/Kolkata",
    });
    tx.academicYear.findFirst.mockImplementation(async ({ where }: { where: { id: string; schoolId: string } }) => {
      if (where.id === YEAR_A && where.schoolId === SCHOOL_A) {
        return { id: YEAR_A, schoolId: SCHOOL_A, name: "2026-27", status: "ACTIVE" };
      }
      return null;
    });
    tx.class.findFirst.mockImplementation(async ({ where }: { where: { id: string; schoolId: string } }) => {
      if (where.id === CLASS_A && where.schoolId === SCHOOL_A) {
        return { id: CLASS_A, schoolId: SCHOOL_A, name: "Grade 10", status: "ACTIVE" };
      }
      return null;
    });
    tx.section.findFirst.mockImplementation(async ({ where }: { where: { id: string; schoolId: string } }) => {
      if (where.id === SECTION_A && where.schoolId === SCHOOL_A) {
        return { id: SECTION_A, schoolId: SCHOOL_A, classId: CLASS_A, name: "A", status: "ACTIVE" };
      }
      if (where.id === SECTION_OTHER && where.schoolId === SCHOOL_A) {
        return { id: SECTION_OTHER, schoolId: SCHOOL_A, classId: CLASS_B, name: "B", status: "ACTIVE" };
      }
      return null;
    });
    tx.user.findUnique.mockResolvedValue(null);
    tx.student.findFirst.mockResolvedValue(null);
    tx.user.create.mockResolvedValue({
      id: NEW_USER,
      mobileNumber: "+919876543210",
      status: "ACTIVE",
    });
    tx.schoolMembership.create.mockResolvedValue({});
    tx.student.create.mockResolvedValue({
      id: NEW_STUDENT,
      fullName: "Asha Rao",
      admissionNumber: "A-101",
      dateOfBirth: null,
      gender: null,
      createdAt: new Date("2026-06-01"),
    });
    tx.enrollment.create.mockResolvedValue({
      id: NEW_ENROLL,
      status: "ACTIVE",
      startDate: new Date("2026-06-01"),
      endDate: null,
    });
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post("/api/v1/students").send(validBody);
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send(validBody);
    expect(res.status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send(validBody);
    expect(res.status).toBe(403);
  });

  it("allows ADMIN to create a student with initial enrollment", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, schoolId: SCHOOL_B });
    expect(res.status).toBe(201);
    expect(res.body.student).toMatchObject({
      fullName: "Asha Rao",
      admissionNumber: "A-101",
      mobileNumber: "+919876543210",
      accountStatus: "ACTIVE",
      currentEnrollment: {
        academicYearName: "2026-27",
        className: "Grade 10",
        sectionName: "A",
        status: "ACTIVE",
      },
    });
    expect(tx.user.create).toHaveBeenCalled();
    expect(tx.enrollment.create.mock.calls[0][0].data.schoolId).toBe(SCHOOL_A);
    expect(tx.enrollment.create.mock.calls[0][0].data.schoolId).not.toBe(SCHOOL_B);
    expect(tx.academicYear.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
  });

  it("rejects a duplicate mobile number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.user.findUnique.mockResolvedValue({ id: "existing", status: "ACTIVE" });
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(409);
    expect(tx.student.create).not.toHaveBeenCalled();
  });

  it("rejects a duplicate admission number", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.student.findFirst.mockResolvedValue({ id: "existing" });
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(409);
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it("rejects an academic year from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, academicYearId: YEAR_B });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
  });

  it("rejects a class from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, classId: CLASS_B });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_class");
  });

  it("rejects a section that belongs to another class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, sectionId: SECTION_OTHER });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
  });

  it("rejects a section from another school", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...validBody, sectionId: "aabb1111-1111-4111-8111-111111111111" });
    expect(res.status).toBe(400);
  });

  it("rolls back when enrollment create fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    tx.enrollment.create.mockRejectedValue(new Error("enrollment failed"));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(validBody);
    expect(res.status).toBe(500);
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("rejects a forged school JWT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_A));
    const res = await request(app)
      .post("/api/v1/students")
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send(validBody);
    expect(res.status).toBe(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
