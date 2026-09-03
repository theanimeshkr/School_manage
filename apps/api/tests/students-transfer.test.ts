import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { signAccessToken } from "../src/auth/tokens.js";

const prisma = vi.hoisted(() => ({
  schoolMembership: { findUnique: vi.fn(), update: vi.fn() },
  student: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  user: { update: vi.fn(), create: vi.fn() },
  academicYear: { findFirst: vi.fn() },
  class: { findFirst: vi.fn() },
  section: { findFirst: vi.fn() },
  enrollment: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    count: vi.fn(),
    delete: vi.fn(),
  },
  fileObject: { findFirst: vi.fn() },
  auditLog: { create: vi.fn() },
  attendanceRecord: { update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
  mark: { update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
  $transaction: vi.fn(),
}));

vi.mock("../src/db.js", () => ({ prisma }));

import { createApp } from "../src/app.js";

const SCHOOL_A = "11111111-1111-1111-1111-111111111111";
const SCHOOL_B = "22222222-2222-2222-2222-222222222222";
const ADMIN_USER = "33333333-3333-3333-3333-333333333333";
const MID = "44444444-4444-4444-4444-444444444444";
const STUDENT_ID = "55555555-5555-4555-8555-555555555555";
const STUDENT_USER = "66666666-6666-4666-8666-666666666666";
const YEAR_ID = "aaaa1111-1111-4111-8111-111111111111";
const CLASS_A = "bbbb1111-1111-4111-8111-111111111111";
const CLASS_B = "bbbb2222-2222-4222-8222-222222222222";
const SECTION_A = "cccc1111-1111-4111-8111-111111111111";
const SECTION_B = "cccc2222-2222-4222-8222-222222222222";
const OLD_ENR = "e1111111-1111-4111-8111-111111111111";
const NEW_ENR = "e2222222-2222-4222-8222-222222222222";
const MOBILE = "+919876543210";

function token(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return signAccessToken({ sub: ADMIN_USER, sid: schoolId, mid: MID, role });
}

function membership(role: "ADMIN" | "TEACHER" | "STUDENT", schoolId = SCHOOL_A) {
  return {
    id: MID,
    userId: ADMIN_USER,
    schoolId,
    role,
    status: "ACTIVE",
    user: { status: "ACTIVE" },
  };
}

const transferBody = {
  academicYearId: YEAR_ID,
  classId: CLASS_B,
  sectionId: SECTION_B,
  effectiveDate: "2026-08-15",
  schoolId: SCHOOL_B,
};

const currentEnrollment = {
  id: OLD_ENR,
  studentId: STUDENT_ID,
  schoolId: SCHOOL_A,
  academicYearId: YEAR_ID,
  classId: CLASS_A,
  sectionId: SECTION_A,
  startDate: new Date("2026-04-01T00:00:00.000Z"),
  endDate: null,
  status: "ACTIVE",
  class: { id: CLASS_A, name: "Grade 10" },
  section: { id: SECTION_A, name: "A" },
};

function detailRow(sectionName: string, startDate: string) {
  return {
    id: STUDENT_ID,
    fullName: "Asha Kumar",
    admissionNumber: "A-101",
    dateOfBirth: new Date("2010-01-15"),
    gender: "Female",
    profileFileId: null,
    createdAt: new Date("2026-04-01"),
    user: { id: STUDENT_USER, mobileNumber: MOBILE, status: "ACTIVE" },
    enrollments: [
      {
        id: sectionName === "B" ? NEW_ENR : OLD_ENR,
        status: "ACTIVE",
        startDate: new Date(`${startDate}T00:00:00.000Z`),
        endDate: null,
        academicYear: { id: YEAR_ID, name: "2026-27" },
        class: { id: CLASS_B, name: "Grade 10" },
        section: { id: SECTION_B, name: sectionName },
      },
    ],
  };
}

describe("POST /api/v1/students/:studentId/transfer", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === "function") return arg(prisma);
      throw new Error("unexpected transaction");
    });
    prisma.student.findFirst
      .mockResolvedValueOnce({
        id: STUDENT_ID,
        userId: STUDENT_USER,
        admissionNumber: "A-101",
      })
      .mockResolvedValueOnce(detailRow("B", "2026-08-15"));
    prisma.academicYear.findFirst.mockResolvedValue({
      id: YEAR_ID,
      schoolId: SCHOOL_A,
      name: "2026-27",
      status: "ACTIVE",
    });
    prisma.class.findFirst.mockResolvedValue({
      id: CLASS_B,
      schoolId: SCHOOL_A,
      name: "Grade 10",
      status: "ACTIVE",
    });
    prisma.section.findFirst.mockResolvedValue({
      id: SECTION_B,
      schoolId: SCHOOL_A,
      classId: CLASS_B,
      name: "B",
      status: "ACTIVE",
    });
    prisma.enrollment.findFirst.mockResolvedValue(currentEnrollment);
    prisma.enrollment.update.mockResolvedValue({ id: OLD_ENR });
    prisma.enrollment.create.mockResolvedValue({ id: NEW_ENR });
    prisma.enrollment.count.mockResolvedValue(1);
    prisma.auditLog.create.mockResolvedValue({});
    prisma.fileObject.findFirst.mockResolvedValue(null);
  });

  it("returns 401 without a token", async () => {
    const res = await request(app).post(`/api/v1/students/${STUDENT_ID}/transfer`).send(transferBody);
    expect(res.status).toBe(401);
  });

  it("forbids TEACHER", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("TEACHER"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("TEACHER")}`)
      .send(transferBody);
    expect(res.status).toBe(403);
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("forbids STUDENT", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("STUDENT"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("STUDENT")}`)
      .send(transferBody);
    expect(res.status).toBe(403);
  });

  it("does not let a cross-school ADMIN transfer the student", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN", SCHOOL_B));
    prisma.student.findFirst.mockReset();
    prisma.student.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN", SCHOOL_B)}`)
      .send(transferBody);
    expect(res.status).toBe(404);
    expect(prisma.student.findFirst.mock.calls[0][0].where).toEqual({
      id: STUDENT_ID,
      schoolId: SCHOOL_B,
      deletedAt: null,
    });
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("transfers the student and preserves identity and history", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);

    expect(res.status).toBe(200);
    expect(res.body.student.id).toBe(STUDENT_ID);
    expect(res.body.student.userId).toBe(STUDENT_USER);
    expect(res.body.student.admissionNumber).toBe("A-101");
    expect(res.body.student.mobileNumber).toBe(MOBILE);
    expect(res.body.student.currentEnrollment.sectionName).toBe("B");

    expect(prisma.enrollment.update).toHaveBeenCalledWith({
      where: { id: OLD_ENR },
      data: {
        status: "TRANSFERRED",
        endDate: new Date("2026-08-14T00:00:00.000Z"),
      },
    });
    expect(prisma.enrollment.create).toHaveBeenCalledWith({
      data: {
        schoolId: SCHOOL_A,
        studentId: STUDENT_ID,
        academicYearId: YEAR_ID,
        classId: CLASS_B,
        sectionId: SECTION_B,
        startDate: new Date("2026-08-15T00:00:00.000Z"),
        status: "ACTIVE",
      },
    });
    expect(prisma.enrollment.count).toHaveBeenCalledWith({
      where: { studentId: STUDENT_ID, schoolId: SCHOOL_A, status: "ACTIVE" },
    });
    expect(prisma.enrollment.delete).not.toHaveBeenCalled();
    expect(prisma.student.update).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.schoolMembership.update).not.toHaveBeenCalled();
    expect(prisma.attendanceRecord.update).not.toHaveBeenCalled();
    expect(prisma.attendanceRecord.delete).not.toHaveBeenCalled();
    expect(prisma.mark.update).not.toHaveBeenCalled();
    expect(prisma.mark.delete).not.toHaveBeenCalled();
    expect(prisma.academicYear.findFirst.mock.calls[0][0].where.schoolId).toBe(SCHOOL_A);
    expect(prisma.class.findFirst.mock.calls[0][0].where).toEqual({ id: CLASS_B, schoolId: SCHOOL_A });
    expect(prisma.section.findFirst.mock.calls[0][0].where).toEqual({
      id: SECTION_B,
      schoolId: SCHOOL_A,
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        schoolId: SCHOOL_A,
        actorUserId: ADMIN_USER,
        action: "enrollment.transfer",
        entityType: "Student",
        entityId: STUDENT_ID,
        metadata: expect.objectContaining({
          previousEnrollmentId: OLD_ENR,
          newEnrollmentId: NEW_ENR,
          previousSectionName: "A",
          newSectionName: "B",
          effectiveDate: "2026-08-15",
        }),
      }),
    });
  });

  it("returns both enrollments from history after a transfer-shaped dataset", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.student.findFirst.mockReset();
    prisma.student.findFirst.mockResolvedValue({ id: STUDENT_ID, fullName: "Asha Kumar" });
    prisma.enrollment.findMany.mockResolvedValue([
      {
        status: "ACTIVE",
        startDate: new Date("2026-08-15T00:00:00.000Z"),
        endDate: null,
        createdAt: new Date("2026-08-15T00:00:00.000Z"),
        academicYear: { name: "2026-27", status: "ACTIVE" },
        class: { name: "Grade 10" },
        section: { name: "B" },
      },
      {
        status: "TRANSFERRED",
        startDate: new Date("2026-04-01T00:00:00.000Z"),
        endDate: new Date("2026-08-14T00:00:00.000Z"),
        createdAt: new Date("2026-04-01T00:00:00.000Z"),
        academicYear: { name: "2026-27", status: "ACTIVE" },
        class: { name: "Grade 10" },
        section: { name: "A" },
      },
    ]);
    const res = await request(app)
      .get(`/api/v1/students/${STUDENT_ID}/enrollments`)
      .set("Authorization", `Bearer ${token("ADMIN")}`);
    expect(res.status).toBe(200);
    expect(res.body.enrollments).toHaveLength(2);
    expect(res.body.enrollments[0]).toMatchObject({
      sectionName: "B",
      status: "ACTIVE",
      startDate: "2026-08-15",
      current: true,
    });
    expect(res.body.enrollments[1]).toMatchObject({
      sectionName: "A",
      status: "TRANSFERRED",
      startDate: "2026-04-01",
      endDate: "2026-08-14",
      current: false,
    });
  });

  it("rejects a section that belongs to another class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.findFirst.mockResolvedValue({
      id: SECTION_B,
      schoolId: SCHOOL_A,
      classId: CLASS_A,
      name: "B",
      status: "ACTIVE",
    });
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("rejects a missing destination class", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_class");
  });

  it("rejects a missing destination section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.section.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_section");
  });

  it("rejects a closed academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue({
      id: YEAR_ID,
      schoolId: SCHOOL_A,
      status: "CLOSED",
    });
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
  });

  it("rejects a missing academic year", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.academicYear.findFirst.mockResolvedValue(null);
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_academic_year");
  });

  it("rejects an invalid effective date", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...transferBody, effectiveDate: "15-08-2026" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_date");
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("rejects a same-day transfer on the enrollment start date", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({ ...transferBody, effectiveDate: "2026-04-01" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_date");
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it("rejects transferring to the current class and section", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.class.findFirst.mockResolvedValue({
      id: CLASS_A,
      schoolId: SCHOOL_A,
      name: "Grade 10",
      status: "ACTIVE",
    });
    prisma.section.findFirst.mockResolvedValue({
      id: SECTION_A,
      schoolId: SCHOOL_A,
      classId: CLASS_A,
      name: "A",
      status: "ACTIVE",
    });
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send({
        academicYearId: YEAR_ID,
        classId: CLASS_A,
        sectionId: SECTION_A,
        effectiveDate: "2026-08-15",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("same_placement");
  });

  it("does not leave a partial transfer when the transaction fails", async () => {
    prisma.schoolMembership.findUnique.mockResolvedValue(membership("ADMIN"));
    prisma.$transaction.mockRejectedValue(new Error("db down"));
    const res = await request(app)
      .post(`/api/v1/students/${STUDENT_ID}/transfer`)
      .set("Authorization", `Bearer ${token("ADMIN")}`)
      .send(transferBody);
    expect(res.status).toBe(500);
    expect(prisma.enrollment.update).not.toHaveBeenCalled();
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
